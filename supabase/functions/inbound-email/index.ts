// Inbound email capture for Dahl Heritage Homes.
// Receives forwarded mail (Resend receiving webhook, or a direct JSON payload),
// stores it raw, classifies PDF/image attachments with Gemini, and files:
//  - leases  -> leases + tenants + lease_tenants + document (when confident)
//  - other property documents -> documents bucket + row
// Anything uncertain becomes an inbox_items row for one-tap review in the app.
// No human or external agent is in this loop.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-capture-secret',
};

interface Attachment {
  filename: string;
  content_type: string;
  content_base64: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

async function geminiClassify(apiKey: string, model: string, att: Attachment, addresses: string[]) {
  const prompt = `You are filing documents for a rental-home business. The houses are: ${addresses.join('; ')}.
Read the attached document and return ONLY JSON with this shape:
{"kind":"lease|statement|invoice|inspection|other","property_address":"<exact address from the list, or null>","confidence":0.0,
 "lease":{"tenants":[{"first_name":"","last_name":""}],"start_date":"YYYY-MM-DD","end_date":"YYYY-MM-DD","monthly_rent":0,"security_deposit":0},
 "title":"<short plain-language title>","summary":"<one sentence>"}
Use kind "lease" only for a signed residential lease contract. Dates must be ISO. If a field is unknown use null.`;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: att.content_type, data: att.content_base64 } },
          ],
        }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '{}';
  return JSON.parse(text);
}

async function geminiStatement(apiKey: string, model: string, att: Attachment, addresses: string[]) {
  const prompt = `This is a monthly property-management statement PDF. It has one page/section per house with a year-to-date table (columns per month). The houses are: ${addresses.join('; ')}.
Extract ONLY the most recent month column that has data. Return ONLY JSON:
{"period_start":"YYYY-MM-01","rows":[{"property_address":"<exact address from list>","rent_collected":0,"other_income":0,"total_income":0,"management_fee":0,"other_expenses":0,"total_expenses":0,"disbursement":0}]}
Rules: total_income = rent_collected + other_income (pet rent counts as other_income). total_expenses = management_fee + other_expenses. disbursement = total_income - total_expenses (may be negative). Use exact numbers from the table; do not round. Include every house in the PDF.`;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: att.content_type, data: att.content_base64 } }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' },
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini statement ${res.status}`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '{}';
  return JSON.parse(text);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const secret = Deno.env.get('CAPTURE_SECRET');
  if (secret && req.headers.get('x-capture-secret') !== secret) {
    return json({ error: 'bad secret' }, 401);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const geminiKey = Deno.env.get('GEMINI_API_KEY')!;
  const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash';

  const payload = await req.json().catch(() => null);
  if (!payload) return json({ error: 'bad json' }, 400);

  // Normalize: Resend receiving webhook or direct payload.
  let from = payload.from ?? payload.data?.from ?? '';
  let subject = payload.subject ?? payload.data?.subject ?? '';
  let text = payload.text ?? '';
  let messageId = payload.message_id ?? payload.data?.email_id ?? null;
  let attachments: Attachment[] = payload.attachments ?? [];

  if (payload.type === 'email.received' && payload.data?.email_id) {
    const resendKey = Deno.env.get('RESEND_API_KEY');
    if (!resendKey) return json({ error: 'RESEND_API_KEY not set' }, 500);
    const emailRes = await fetch(`https://api.resend.com/emails/receiving/${payload.data.email_id}`, {
      headers: { Authorization: `Bearer ${resendKey}` },
    });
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
      if (!attRes.ok) continue;
      const attData = await attRes.json();
      if (attData.download_url) {
        const fileRes = await fetch(attData.download_url);
        const buf = new Uint8Array(await fileRes.arrayBuffer());
        let binary = '';
        for (let i = 0; i < buf.length; i += 8192) {
          binary += String.fromCharCode(...buf.subarray(i, i + 8192));
        }
        attachments.push({
          filename: att.filename ?? 'attachment',
          content_type: att.content_type ?? 'application/octet-stream',
          content_base64: btoa(binary),
        });
      }
    }
  }

  const { data: emailRow, error: emailErr } = await supabase
    .from('inbound_emails')
    .upsert(
      { message_id: messageId, sender: from, subject, body_text: text, raw: { subject, from }, status: 'processing' },
      { onConflict: 'message_id' },
    )
    .select()
    .single();
  if (emailErr) return json({ error: emailErr.message }, 500);

  const { data: properties } = await supabase
    .from('properties')
    .select('id, address_line1')
    .eq('is_active', true);
  const addresses = (properties ?? []).map((p: any) => p.address_line1);
  const byAddress = new Map((properties ?? []).map((p: any) => [p.address_line1.toLowerCase(), p.id]));

  const results: unknown[] = [];
  try {
    for (const att of attachments) {
      if (!/pdf|image\//.test(att.content_type)) continue;
      if (att.content_base64.length > 14_000_000) continue; // ~10MB
      const info = await geminiClassify(geminiKey, model, att, addresses);
      const propertyId = info.property_address
        ? byAddress.get(String(info.property_address).toLowerCase()) ?? null
        : null;
      const confident = (info.confidence ?? 0) >= 0.75 && propertyId;

      // Always keep the file itself.
      const path = `${propertyId ?? 'unfiled'}/${Date.now()}-${att.filename.replace(/[^\w.\-]+/g, '_')}`;
      const bytes = Uint8Array.from(atob(att.content_base64), (c) => c.charCodeAt(0));
      await supabase.storage.from('documents').upload(path, bytes, { contentType: att.content_type });

      if (info.kind === 'lease' && confident && info.lease?.start_date && info.lease?.monthly_rent) {
        const { data: existing } = await supabase
          .from('leases')
          .select('id')
          .eq('property_id', propertyId)
          .eq('start_date', info.lease.start_date)
          .eq('status', 'active');
        if (!existing?.length) {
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
          if (leaseErr) throw leaseErr;
          for (const tenant of info.lease.tenants ?? []) {
            if (!tenant.first_name && !tenant.last_name) continue;
            const { data: t } = await supabase
              .from('tenants')
              .insert({ first_name: tenant.first_name, last_name: tenant.last_name, is_active: true })
              .select()
              .single();
            if (t) await supabase.from('lease_tenants').insert({ lease_id: lease.id, tenant_id: t.id });
          }
          await supabase.from('documents').insert({
            title: info.title ?? `Lease — ${info.property_address}`,
            description: info.summary ?? `Lease received by email: ${subject}`,
            property_id: propertyId,
            storage_path: path,
            is_active: true,
          });
          results.push({ file: att.filename, filed: 'lease', property: info.property_address });
          continue;
        }
        results.push({ file: att.filename, filed: 'lease-duplicate-skipped' });
        continue;
      }

      if (info.kind === 'statement') {
        const stmt = await geminiStatement(geminiKey, model, att, addresses);
        const rows = stmt.rows ?? [];
        const problems: string[] = [];
        if (!stmt.period_start || rows.length < 8) problems.push(`only ${rows.length} rows`);
        for (const row of rows) {
          if (!byAddress.get(String(row.property_address).toLowerCase())) problems.push(`unknown house ${row.property_address}`);
          const check = Math.abs((row.total_income - row.total_expenses) - row.disbursement);
          if (check > 0.02) problems.push(`${row.property_address}: income-expenses != disbursement (off $${check.toFixed(2)})`);
        }
        if (problems.length === 0) {
          for (const row of rows) {
            await supabase.from('monthly_statements').upsert({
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
            }, { onConflict: 'property_id,period_start' });
          }
          results.push({ file: att.filename, filed: 'statement', period: stmt.period_start, houses: rows.length });
          // Proactive Telegram heads-up to the siblings group.
          try {
            const tgToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
            const tgChats = (Deno.env.get('TELEGRAM_ALLOWED_CHAT_IDS') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
            if (tgToken && tgChats.length) {
              const total = (k: string) => rows.reduce((a: number, r: any) => a + Number(r[k] ?? 0), 0);
              const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
              const monthName = new Date(stmt.period_start + 'T12:00:00').toLocaleString('en-US', { month: 'long', year: 'numeric' });
              const zeroIncome = rows.filter((r: any) => Number(r.total_income) === 0).map((r: any) => r.property_address);
              const negative = rows.filter((r: any) => Number(r.disbursement) < 0)
                .map((r: any) => `${r.property_address} (${money(Number(r.disbursement))})`);
              const bigExpenses = rows.filter((r: any) => Number(r.total_expenses) > 500)
                .map((r: any) => `${r.property_address} (${money(Number(r.total_expenses))} expenses)`);
              const lines = [
                `📊 ${monthName} statement from Momentum is in and filed.`,
                `Revenue ${money(total('total_income'))} · Expenses ${money(total('total_expenses'))} · Disbursement ${money(total('disbursement'))} across ${rows.length} houses.`,
              ];
              if (zeroIncome.length) lines.push(`No income: ${zeroIncome.join(', ')}.`);
              if (negative.length) lines.push(`Negative disbursement: ${negative.join(', ')}.`);
              if (bigExpenses.length) lines.push(`Larger expenses: ${bigExpenses.join(', ')}.`);
              lines.push('Ask me anything about it with /ask.');
              for (const chatId of tgChats) {
                await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ chat_id: chatId, text: lines.join('\n') }),
                });
              }
            }
          } catch (err) {
            console.error('telegram notify failed', String(err).slice(0, 200));
          }
        } else {
          await supabase.from('inbox_items').insert({
            kind: 'statement',
            title: info.title ?? 'Monthly statement needs review',
            detail: `Statement checks failed: ${problems.join('; ')} (from ${from}: ${subject})`,
            payload: { ...stmt, storage_path: path, filename: att.filename },
            source_email_id: emailRow.id,
          });
          results.push({ file: att.filename, filed: 'inbox-review', kind: 'statement', problems });
        }
        continue;
      }

      if (confident) {
        await supabase.from('documents').insert({
          title: info.title ?? att.filename,
          description: info.summary ?? `Received by email: ${subject}`,
          property_id: propertyId,
          storage_path: path,
          is_active: true,
        });
        results.push({ file: att.filename, filed: 'document', property: info.property_address });
      } else {
        await supabase.from('inbox_items').insert({
          kind: info.kind ?? 'document',
          title: info.title ?? att.filename,
          detail: `${info.summary ?? ''} (from ${from}: ${subject})`.trim(),
          property_id: propertyId,
          payload: { ...info, storage_path: path, filename: att.filename },
          source_email_id: emailRow.id,
        });
        results.push({ file: att.filename, filed: 'inbox-review', kind: info.kind });
      }
    }
    await supabase
      .from('inbound_emails')
      .update({ status: 'processed', processed_at: new Date().toISOString() })
      .eq('id', emailRow.id);
    return json({ ok: true, results });
  } catch (err) {
    await supabase
      .from('inbound_emails')
      .update({ status: 'error', error_detail: String(err).slice(0, 500) })
      .eq('id', emailRow.id);
    return json({ ok: false, error: String(err) }, 500);
  }
});
