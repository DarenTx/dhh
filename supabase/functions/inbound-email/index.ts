// Inbound email capture for Dahl Heritage Homes.
// Receives forwarded mail (Resend receiving webhook, or a direct JSON
// payload gated by CAPTURE_SECRET), stores it raw, classifies attachments
// with Gemini, and files:
//  - leases     -> leases + tenants + lease_tenants + document (confident)
//  - statements -> monthly_statements rows + LLC-wide document (PDF kept)
//  - documents  -> documents bucket + row, house or LLC-wide, when confident
//                 AND capture_settings.document_auto_file is on (rollout flag)
// Anything uncertain, oversize, unsupported, or errored becomes an
// inbox_items row for one-tap review in the app. Junk (inline logos,
// repeat-hash boilerplate, classifier junk) is dropped and logged on
// inbound_emails.results. No human or external agent is in this loop.
//
// Sender trust tiers (Daren, 2026-12-20): @okcmomentum.com is trusted
// (structured lease/statement paths + document auto-file as configured).
// Any other sender is accepted, but every attachment queues in the Inbox
// for human approval — never auto-filed, auto-parsed, or auto-created.
// Junk filtering and hash dedupe apply to both tiers.
//
// Security: verify_jwt=false (webhook). Resend deliveries are Svix-verified
// when RESEND_WEBHOOK_SECRET is set; until then the Resend path can only
// trigger a fetch of a real received email, so content cannot be injected
// (mail sent straight to the capture address lands in the Inbox queue at
// worst, as an unknown sender). Direct payloads require CAPTURE_SECRET.
// See docs/email-capture.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  buildInboxPayload,
  bytesToBase64,
  filingDecision,
  hashDecision,
  senderTier,
  isInlineImage,
  isSupportedType,
  MAX_CLASSIFY_BYTES,
  MAX_STORAGE_BYTES,
  sha256Hex,
  verifySvixSignature,
  type DocumentKind,
  type Scope,
} from './capture-logic.ts';
import { buildStatementAnnouncement, statementIntentRows } from './statement-announcement.ts';

interface Attachment {
  filename: string;
  contentType: string;
  contentDisposition: string | null;
  contentId: string | null;
  bytes: Uint8Array;
}

interface ClassifyResult {
  kind: DocumentKind;
  is_document: boolean;
  scope: Scope;
  property_address: string | null;
  confidence: number;
  title: string | null;
  summary: string | null;
  lease?: {
    tenants?: { first_name: string; last_name: string }[];
    start_date?: string | null;
    end_date?: string | null;
    monthly_rent?: number | null;
    security_deposit?: number | null;
  } | null;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function geminiJson(
  apiKey: string,
  model: string,
  prompt: string,
  att: Attachment,
  temperature: number,
): Promise<any> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: { mime_type: att.contentType, data: bytesToBase64(att.bytes) },
              },
            ],
          },
        ],
        generationConfig: { temperature, responseMimeType: 'application/json' },
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text =
    data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '{}';
  return JSON.parse(text);
}

function classifyPrompt(addresses: string[], subject: string, bodyText: string): string {
  return `You are filing documents for a rental-home business (Dahl Heritage Homes LLC). The houses are: ${addresses.join('; ')}.
The email subject is: ${JSON.stringify(subject)}
The email body is: ${JSON.stringify(bodyText.slice(0, 2000))}
Read the attached file, using the subject/body as context, and return ONLY JSON with this shape:
{"kind":"lease|statement|invoice|inspection|notice|insurance|tax|legal|other|junk","is_document":true,"scope":"house|llc|null","property_address":"<exact address from the list, or null>","confidence":0.0,
 "lease":{"tenants":[{"first_name":"","last_name":""}],"start_date":"YYYY-MM-DD","end_date":"YYYY-MM-DD","monthly_rent":0,"security_deposit":0},
 "title":"<short plain-language title>","summary":"<one sentence>"}
Kind guide: lease = signed residential lease contract; statement = monthly property-management statement; invoice = bill/repair invoice/receipt; inspection = inspection report; notice = tenant/legal notice (late rent, eviction, HOA, city); insurance = policy/declaration/claim; tax = tax bill/assessment/1099; legal = contract/court/attorney document; other = a real document that fits none of these; junk = logo, signature image, decorative art, blank page, marketing flyer, or anything that is not a business record.
Set is_document=false exactly when kind is "junk". scope is "house" when the document is about one specific house (set property_address from the list), "llc" when it covers the whole business or several houses (property_address null), null when unclear. confidence is your confidence in kind+scope+house together. Dates must be ISO. If a field is unknown use null.`;
}

function statementPrompt(addresses: string[]): string {
  return `This is a monthly property-management statement PDF. It has one page/section per house with a year-to-date table (columns per month). The houses are: ${addresses.join('; ')}.
Extract ONLY the most recent month column that has data. Return ONLY JSON:
{"period_start":"YYYY-MM-01","rows":[{"property_address":"<exact address from list>","rent_collected":0,"other_income":0,"total_income":0,"management_fee":0,"other_expenses":0,"total_expenses":0,"disbursement":0}]}
Rules: total_income = rent_collected + other_income (pet rent counts as other_income). total_expenses = management_fee + other_expenses. disbursement = total_income - total_expenses (may be negative). Use exact numbers from the table; do not round. Include every house in the PDF.`;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const rawBody = await req.text();
  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: 'bad json' }, 400);
  }

  const isResendWebhook = payload.type === 'email.received' && Boolean(payload.data?.email_id);

  // --- Authentication -------------------------------------------------------
  if (isResendWebhook) {
    const webhookSecret = Deno.env.get('RESEND_WEBHOOK_SECRET');
    if (webhookSecret) {
      const verified = await verifySvixSignature({
        secret: webhookSecret,
        svixId: req.headers.get('svix-id'),
        svixTimestamp: req.headers.get('svix-timestamp'),
        svixSignature: req.headers.get('svix-signature'),
        rawBody,
      });
      if (!verified) return json({ error: 'bad webhook signature' }, 401);
    } else {
      // Interim posture (see docs/email-capture.md): without the signing
      // secret a caller can only name a real received email_id, and
      // processing is idempotent, so this cannot inject content. Unknown
      // senders queue for approval and never auto-file.
      console.warn('RESEND_WEBHOOK_SECRET unset; Svix verification skipped');
    }
  } else {
    // Direct payloads carry file content, so they always need the secret.
    const secret = Deno.env.get('CAPTURE_SECRET');
    if (!secret || req.headers.get('x-capture-secret') !== secret) {
      return json({ error: 'bad secret' }, 401);
    }
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const geminiKey = Deno.env.get('GEMINI_API_KEY')!;
  const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash';

  // --- Normalize ------------------------------------------------------------
  let from = String(payload.from ?? payload.data?.from ?? '');
  let subject = String(payload.subject ?? payload.data?.subject ?? '');
  let text = String(payload.text ?? '');
  let messageId: string | null = payload.message_id ?? payload.data?.email_id ?? null;
  const attachments: Attachment[] = [];

  if (isResendWebhook) {
    const resendKey = Deno.env.get('RESEND_API_KEY');
    if (!resendKey) return json({ error: 'RESEND_API_KEY not set' }, 500);
    const emailRes = await fetch(
      `https://api.resend.com/emails/receiving/${payload.data.email_id}`,
      { headers: { Authorization: `Bearer ${resendKey}` } },
    );
    if (!emailRes.ok) return json({ error: `Resend fetch ${emailRes.status}` }, 502);
    const email = await emailRes.json();
    from = email.from ?? from;
    subject = email.subject ?? subject;
    text = email.text ?? '';
    for (const att of email.attachments ?? []) {
      const attRes = await fetch(
        `https://api.resend.com/emails/receiving/${payload.data.email_id}/attachments/${att.id}`,
        { headers: { Authorization: `Bearer ${resendKey}` } },
      );
      if (!attRes.ok) {
        throw new Error(`Resend attachment fetch ${attRes.status} for ${att.filename ?? att.id}`);
      }
      const attData = await attRes.json();
      if (!attData.download_url) {
        throw new Error(`Resend attachment ${att.filename ?? att.id} has no download_url`);
      }
      const fileRes = await fetch(attData.download_url);
      if (!fileRes.ok) throw new Error(`Attachment download ${fileRes.status}`);
      attachments.push({
        filename: att.filename ?? attData.filename ?? 'attachment',
        contentType: att.content_type ?? attData.content_type ?? 'application/octet-stream',
        contentDisposition: att.content_disposition ?? attData.content_disposition ?? null,
        contentId: att.content_id ?? attData.content_id ?? null,
        bytes: new Uint8Array(await fileRes.arrayBuffer()),
      });
    }
  } else {
    for (const att of payload.attachments ?? []) {
      attachments.push({
        filename: att.filename ?? 'attachment',
        contentType: att.content_type ?? 'application/octet-stream',
        contentDisposition: att.content_disposition ?? null,
        contentId: att.content_id ?? null,
        bytes: Uint8Array.from(atob(att.content_base64 ?? ''), (c) => c.charCodeAt(0)),
      });
    }
    // Idempotency key for direct payloads that carry no message_id.
    if (!messageId) {
      messageId = `direct:${await sha256Hex(new TextEncoder().encode(rawBody))}`;
    }
  }

  // --- Idempotent retry: already-processed message short-circuits ----------
  const { data: existingEmail } = await supabase
    .from('inbound_emails')
    .select('id, status')
    .eq('message_id', messageId)
    .maybeSingle();
  if (existingEmail?.status === 'processed') {
    return json({ ok: true, duplicate: true, results: [] });
  }
  // Rows quarantined under the old allowlist policy fall through and
  // reprocess under trust tiers (unknown sender -> Inbox queue).

  // --- Sender trust tier -----------------------------------------------------
  const tier = senderTier(from);
  const trusted = tier === 'trusted';

  const { data: emailRow, error: emailErr } = await supabase
    .from('inbound_emails')
    .upsert(
      {
        message_id: messageId,
        sender: from,
        subject,
        body_text: text,
        raw: { subject, from },
        status: 'processing',
        error_detail: null,
      },
      { onConflict: 'message_id' },
    )
    .select()
    .single();
  if (emailErr) return json({ error: emailErr.message }, 500);

  // Past houses included: a closing/insurance document for a sold house
  // should still file to that house's history, not queue as unknown.
  const { data: properties } = await supabase
    .from('properties')
    .select('id, address_line1');
  const addresses = (properties ?? []).map((p: any) => p.address_line1);
  const byAddress = new Map(
    (properties ?? []).map((p: any) => [p.address_line1.toLowerCase(), p.id]),
  );

  const { data: autoFileSetting } = await supabase
    .from('capture_settings')
    .select('value')
    .eq('key', 'document_auto_file')
    .maybeSingle();
  const documentAutoFile = autoFileSetting?.value === true;

  const results: Record<string, unknown>[] = [];
  let unhandledErrors = 0;

  const queueInbox = async (input: {
    kind: string;
    title: string;
    detail: string;
    propertyId: string | null;
    payload: ReturnType<typeof buildInboxPayload> & Record<string, unknown>;
  }) => {
    const { error } = await supabase.from('inbox_items').insert({
      kind: input.kind,
      title: input.title,
      detail: input.detail,
      property_id: input.propertyId,
      payload: input.payload,
      source_email_id: emailRow.id,
    });
    if (error) throw new Error(`inbox insert failed: ${error.message}`);
  };

  const fileDocument = async (input: {
    title: string;
    description: string;
    propertyId: string | null;
    storagePath: string;
    sha256: string;
  }) => {
    const { error } = await supabase.from('documents').insert({
      title: input.title,
      description: input.description,
      property_id: input.propertyId,
      storage_path: input.storagePath,
      sha256: input.sha256,
      is_active: true,
    });
    if (error) throw new Error(`document insert failed: ${error.message}`);
  };

  for (const att of attachments) {
    // Per-attachment isolation: one bad file queues for review and never
    // blocks the rest of the email.
    let sha256: string | null = null;
    let storagePath: string | null = null;
    let info: ClassifyResult | null = null;
    let propertyId: string | null = null;
    try {
      sha256 = await sha256Hex(att.bytes);

      // Record the sighting before deciding, so repeat boilerplate learns.
      const { data: hashRow } = await supabase
        .from('attachment_hashes')
        .select('sightings, blocklisted')
        .eq('sha256', sha256)
        .maybeSingle();
      const sightings = (hashRow?.sightings ?? 0) + 1;
      const { error: hashErr } = await supabase.from('attachment_hashes').upsert(
        {
          sha256,
          sightings,
          blocklisted: hashRow?.blocklisted ?? false,
          last_seen: new Date().toISOString(),
          example_name: att.filename,
        },
        { onConflict: 'sha256' },
      );
      if (hashErr) throw new Error(`attachment_hashes upsert failed: ${hashErr.message}`);

      // Duplicate = same bytes already filed, or already queued with the
      // file safely in storage. (An errored queue row without a stored
      // file does not count, so a retry can still rescue the document.)
      const { data: filedDoc } = await supabase
        .from('documents')
        .select('id')
        .eq('sha256', sha256)
        .limit(1)
        .maybeSingle();
      let queued = false;
      if (!filedDoc) {
        const { data: queuedRows } = await supabase
          .from('inbox_items')
          .select('payload')
          .eq('payload->>sha256', sha256);
        queued = (queuedRows ?? []).some((r: any) => r.payload?.storage_path);
      }

      const decision = hashDecision({
        sightings,
        blocklisted: hashRow?.blocklisted ?? false,
        alreadyFiledOrQueued: Boolean(filedDoc) || queued,
      });
      if (decision !== 'process') {
        results.push({ file: att.filename, outcome: decision, sha256, sightings });
        continue;
      }

      if (isInlineImage(att)) {
        results.push({ file: att.filename, outcome: 'skipped-inline-image', sha256, sightings });
        continue;
      }

      // Oversize / unsupported: never silence — queue with what we have.
      if (!isSupportedType(att.contentType) || att.bytes.length > MAX_CLASSIFY_BYTES) {
        const reason = !isSupportedType(att.contentType)
          ? `unsupported type ${att.contentType}`
          : `oversize (${att.bytes.length} bytes)`;
        if (isSupportedType(att.contentType) && att.bytes.length <= MAX_STORAGE_BYTES) {
          storagePath = `unfiled/${sha256.slice(0, 16)}-${att.filename.replace(/[^\w.\-]+/g, '_')}`;
          const { error: upErr } = await supabase.storage
            .from('documents')
            .upload(storagePath, att.bytes, { contentType: att.contentType, upsert: true });
          if (upErr) throw new Error(`storage upload failed: ${upErr.message}`);
        }
        await queueInbox({
          kind: 'other',
          title: att.filename,
          detail: `Attachment needs manual filing: ${reason} (from ${from}: ${subject})`,
          propertyId: null,
          payload: buildInboxPayload({
            kind: 'other',
            title: att.filename,
            summary: null,
            confidence: null,
            scope: null,
            storagePath,
            contentType: att.contentType,
            originalName: att.filename,
            sha256,
            error: reason,
            from,
            subject,
            senderTrusted: trusted,
          }),
        });
        results.push({ file: att.filename, outcome: 'queued-inbox', reason, sha256 });
        continue;
      }

      info = await geminiJson(geminiKey, model, classifyPrompt(addresses, subject, text), att, 0.1);
      propertyId = info.property_address
        ? (byAddress.get(String(info.property_address).toLowerCase()) ?? null)
        : null;
      if (info.scope === 'llc') propertyId = null;

      const filing = filingDecision(
        {
          kind: info.kind,
          isDocument: info.is_document !== false,
          confidence: info.confidence ?? 0,
          scope: info.scope ?? null,
          propertyId,
          leaseReady: Boolean(info.lease?.start_date && info.lease?.monthly_rent),
        },
        documentAutoFile,
        tier,
      );

      if (filing.action === 'drop-junk') {
        results.push({
          file: att.filename,
          outcome: 'dropped-junk',
          kind: info.kind,
          sha256,
          sightings,
        });
        continue;
      }

      // Keep the file itself before any structured filing. Deterministic
      // path + upsert makes retries idempotent.
      storagePath = `${trusted ? (propertyId ?? 'llc') : 'unfiled'}/${sha256.slice(0, 16)}-${att.filename.replace(/[^\w.\-]+/g, '_')}`;
      const { error: uploadErr } = await supabase.storage
        .from('documents')
        .upload(storagePath, att.bytes, { contentType: att.contentType, upsert: true });
      if (uploadErr) throw new Error(`storage upload failed: ${uploadErr.message}`);

      const title = info.title ?? att.filename;
      const description = info.summary ?? `Received by email: ${subject}`;

      if (filing.action === 'create-lease' && info.lease) {
        const { data: existingLease } = await supabase
          .from('leases')
          .select('id')
          .eq('property_id', propertyId)
          .eq('start_date', info.lease.start_date)
          .eq('status', 'active');
        if (!existingLease?.length) {
          const { data: lease, error: leaseErr } = await supabase
            .from('leases')
            .insert({
              property_id: propertyId,
              start_date: info.lease.start_date,
              end_date: info.lease.end_date,
              monthly_rent: info.lease.monthly_rent,
              security_deposit: info.lease.security_deposit,
              status: 'active',
              is_active: true,
            })
            .select()
            .single();
          if (leaseErr) throw new Error(`lease insert failed: ${leaseErr.message}`);
          for (const tenant of info.lease.tenants ?? []) {
            if (!tenant.first_name && !tenant.last_name) continue;
            const { data: t, error: tenantErr } = await supabase
              .from('tenants')
              .insert({
                first_name: tenant.first_name,
                last_name: tenant.last_name,
                is_active: true,
              })
              .select()
              .single();
            if (tenantErr) throw new Error(`tenant insert failed: ${tenantErr.message}`);
            const { error: linkErr } = await supabase
              .from('lease_tenants')
              .insert({ lease_id: lease.id, tenant_id: t.id });
            if (linkErr) throw new Error(`lease_tenant insert failed: ${linkErr.message}`);
          }
          await fileDocument({ title, description, propertyId, storagePath, sha256 });
          results.push({ file: att.filename, outcome: 'filed-lease', propertyId, sha256 });
        } else {
          // Same lease, different scan: keep the file as a house document.
          await fileDocument({ title, description, propertyId, storagePath, sha256 });
          results.push({
            file: att.filename,
            outcome: 'filed-document',
            reason: 'lease already exists',
            propertyId,
            sha256,
          });
        }
        continue;
      }

      if (filing.action === 'parse-statement') {
        const stmt = await geminiJson(geminiKey, model, statementPrompt(addresses), att, 0);
        const rows = stmt.rows ?? [];
        const problems: string[] = [];
        if (!stmt.period_start || rows.length < 8) problems.push(`only ${rows.length} rows`);
        for (const row of rows) {
          if (!byAddress.get(String(row.property_address).toLowerCase())) {
            problems.push(`unknown house ${row.property_address}`);
          }
          const check = Math.abs(row.total_income - row.total_expenses - row.disbursement);
          if (check > 0.02) {
            problems.push(
              `${row.property_address}: income-expenses != disbursement (off $${check.toFixed(2)})`,
            );
          }
        }
        if (problems.length > 0) {
          await queueInbox({
            kind: 'statement',
            title: info.title ?? 'Monthly statement needs review',
            detail: `Statement checks failed: ${problems.join('; ')} (from ${from}: ${subject})`,
            propertyId: null,
            payload: {
              ...buildInboxPayload({
                kind: 'statement',
                title,
                summary: info.summary,
                confidence: info.confidence,
                scope: 'llc',
                storagePath,
                contentType: att.contentType,
                originalName: att.filename,
                sha256,
                error: problems.join('; '),
                from,
                subject,
                senderTrusted: trusted,
              }),
              period_start: stmt.period_start ?? null,
              rows,
            },
          });
          results.push({
            file: att.filename,
            outcome: 'queued-inbox',
            kind: 'statement',
            problems,
            sha256,
          });
          continue;
        }

        for (const row of rows) {
          const { error: stmtErr } = await supabase.from('monthly_statements').upsert(
            {
              property_id: byAddress.get(String(row.property_address).toLowerCase()),
              period_start: stmt.period_start,
              rent_collected: row.rent_collected ?? 0,
              other_income: row.other_income ?? 0,
              total_income: row.total_income,
              management_fee: row.management_fee ?? 0,
              other_expenses: row.other_expenses ?? 0,
              total_expenses: row.total_expenses,
              disbursement: row.disbursement,
              source: 'Momentum Real Estate',
              source_detail: `Email capture: ${subject}`,
              is_active: true,
            },
            { onConflict: 'property_id,period_start' },
          );
          if (stmtErr) throw new Error(`statement upsert failed: ${stmtErr.message}`);
        }
        // Keep the statement PDF itself as an LLC-wide document.
        await fileDocument({
          title: info.title ?? `Momentum statement ${stmt.period_start}`,
          description,
          propertyId: null,
          storagePath,
          sha256,
        });
        results.push({
          file: att.filename,
          outcome: 'filed-statement',
          period: stmt.period_start,
          houses: rows.length,
          sha256,
        });

        // Proactive Telegram heads-up to the siblings group.
        try {
          const tgToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
          const tgChats = (Deno.env.get('TELEGRAM_ALLOWED_CHAT_IDS') ?? '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
          if (tgToken && tgChats.length) {
            // Announcement text/highlights plus a "See the numbers"
            // button deep-linking to Money at the statement month.
            const announcement = buildStatementAnnouncement(rows, stmt.period_start);
            let sent = 0;
            for (const chatId of tgChats) {
              const res = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  chat_id: chatId,
                  text: announcement.text,
                  ...(announcement.replyMarkup ? { reply_markup: announcement.replyMarkup } : {}),
                }),
              });
              if (res.ok) sent++;
            }
            // The client may drop startapp=money-YYYY-MM on the button
            // tap (proven 2026-12-24 for startapp=staging), and the tap
            // itself is invisible to the bot. Seed a per-owner intent
            // so each owner's first production open in the window
            // lands on Money at the statement month either way
            // (telegram-auth consumes it). Only when the announcement
            // actually reached a chat.
            if (sent > 0 && announcement.month) {
              const { data: identities } = await supabase
                .from('telegram_identities')
                .select('telegram_user_id')
                .eq('is_active', true);
              const intents = statementIntentRows(
                (identities ?? []).map((i: any) => i.telegram_user_id),
                stmt.period_start,
              );
              if (intents.length) {
                const { error: intentErr } = await supabase
                  .from('telegram_mini_app_intents')
                  .upsert(intents, { onConflict: 'telegram_user_id' });
                if (intentErr) {
                  console.error('statement intent seed failed', intentErr.message);
                }
              }
            }
          }
        } catch (err) {
          console.error('telegram notify failed', String(err).slice(0, 200));
        }
        continue;
      }

      if (filing.action === 'file-house-document' || filing.action === 'file-llc-document') {
        await fileDocument({
          title,
          description,
          propertyId: filing.action === 'file-llc-document' ? null : propertyId,
          storagePath,
          sha256,
        });
        results.push({
          file: att.filename,
          outcome: 'filed-document',
          kind: info.kind,
          scope: info.scope,
          propertyId: filing.action === 'file-llc-document' ? null : propertyId,
          sha256,
        });
        continue;
      }

      // queue-inbox with the classifier's guess for one-tap filing.
      await queueInbox({
        kind: info.kind,
        title,
        detail: `${info.summary ?? ''} (${filing.reason}; from ${from}: ${subject})`.trim(),
        propertyId,
        payload: buildInboxPayload({
          kind: info.kind,
          title,
          summary: info.summary,
          confidence: info.confidence,
          propertyId,
          propertyAddress: info.property_address,
          scope: info.scope ?? null,
          storagePath,
          contentType: att.contentType,
          originalName: att.filename,
          sha256,
          from,
          subject,
          wouldAutoFile: filing.wouldAutoFile,
          senderTrusted: trusted,
        }),
      });
      results.push({
        file: att.filename,
        outcome: 'queued-inbox',
        kind: info.kind,
        reason: filing.reason,
        would_auto_file: filing.wouldAutoFile,
        sender_tier: tier,
        sha256,
      });
    } catch (err) {
      const message = String(err instanceof Error ? err.message : err).slice(0, 500);
      console.error(`attachment ${att.filename} failed`, message);
      try {
        await queueInbox({
          kind: info?.kind ?? 'other',
          title: info?.title ?? att.filename,
          detail: `Processing failed: ${message} (from ${from}: ${subject})`,
          propertyId,
          payload: buildInboxPayload({
            kind: info?.kind ?? 'other',
            title: info?.title ?? att.filename,
            summary: info?.summary ?? null,
            confidence: info?.confidence ?? null,
            propertyId,
            propertyAddress: info?.property_address ?? null,
            scope: info?.scope ?? null,
            storagePath,
            contentType: att.contentType,
            originalName: att.filename,
            sha256,
            error: message,
            from,
            subject,
            senderTrusted: trusted,
          }),
        });
        results.push({ file: att.filename, outcome: 'queued-inbox', error: message, sha256 });
      } catch (queueErr) {
        unhandledErrors++;
        results.push({
          file: att.filename,
          outcome: 'error',
          error: `${message}; queue failed: ${String(queueErr).slice(0, 200)}`,
          sha256,
        });
      }
    }
  }

  const failed = results.filter((r) => r.outcome === 'error' || r.error);
  await supabase
    .from('inbound_emails')
    .update({
      status: unhandledErrors > 0 ? 'error' : 'processed',
      processed_at: new Date().toISOString(),
      results,
      error_detail: failed.length
        ? failed
            .map((r) => `${r.file}: ${r.error}`)
            .join('; ')
            .slice(0, 500)
        : null,
    })
    .eq('id', emailRow.id);

  // 500 only when something could not even be queued, so Resend retries
  // (processing is idempotent). Handled per-attachment errors return 200.
  return json({ ok: unhandledErrors === 0, results }, unhandledErrors > 0 ? 500 : 200);
});
