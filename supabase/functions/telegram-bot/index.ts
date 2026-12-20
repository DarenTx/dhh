// Telegram group assistant for Dahl Heritage Homes.
//
// Behaviour (agreed 2026-12-19): the bot sits in the siblings' Telegram
// group, reads along silently, and only speaks when called on — an
// @mention, a reply to one of its messages, or /ask, /catchup, /help.
// Everything it can see is stored in telegram_messages first, so nothing
// is lost even if classification/answering fails. Clear house notes are
// filed to the house; possible expenses go to the app Inbox for one-tap
// review (the owed-to-family list needs a known person, which a Telegram
// display name is not).
//
// Secrets (Supabase Edge Function secrets):
//   TELEGRAM_BOT_TOKEN        from @BotFather
//   TELEGRAM_WEBHOOK_SECRET   chosen by us; passed to setWebhook as
//                             secret_token and checked on every update
//   TELEGRAM_ALLOWED_CHAT_IDS comma-separated group chat ids allowed to
//                             get answers/filing. Until a chat is listed,
//                             the bot only answers /chatid there, so a
//                             stranger adding the bot elsewhere cannot
//                             query the database.
//   TELEGRAM_BOT_USERNAME     optional; otherwise resolved via getMe
//   GEMINI_API_KEY / GEMINI_MODEL  same as the other functions
//
// Deploy with JWT verification OFF (Telegram cannot send a Supabase JWT);
// the webhook secret is the authentication. See docs/telegram-bot.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function telegram(token: string, method: string, payload: unknown) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Telegram ${method} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function geminiText(apiKey: string, model: string, prompt: string, jsonMode = false) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: jsonMode ? 0.1 : 0.3,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '';
}

// deno-lint-ignore no-explicit-any
async function businessContext(supabase: any): Promise<string> {
  const [{ data: properties }, { data: leases }, { data: statements }] = await Promise.all([
    supabase.from('properties').select('id, address_line1').eq('is_active', true).order('address_line1'),
    supabase.from('leases').select('property_id, monthly_rent, start_date, end_date, status').eq('status', 'active').eq('is_active', true),
    supabase.from('monthly_statements')
      .select('property_id, period_start, total_income, total_expenses, disbursement')
      .order('period_start', { ascending: false }).limit(500),
  ]);
  const leaseByProperty = new Map((leases ?? []).map((l: any) => [l.property_id, l]));
  const latestByProperty = new Map<string, any>();
  for (const s of statements ?? []) {
    if (!latestByProperty.has(s.property_id)) latestByProperty.set(s.property_id, s);
  }
  const lines = (properties ?? []).map((p: any) => {
    const lease = leaseByProperty.get(p.id);
    const stmt = latestByProperty.get(p.id);
    return `- ${p.address_line1}: ${lease ? `rented $${lease.monthly_rent}/mo, lease ends ${lease.end_date}` : 'no active lease (vacant)'}`
      + (stmt ? `; latest statement ${stmt.period_start}: income $${stmt.total_income}, expenses $${stmt.total_expenses}, disbursement $${stmt.disbursement}` : '');
  });
  // Precomputed totals so the model never does arithmetic over rows.
  const byYear = new Map<string, { income: number; expenses: number; disbursement: number; months: Set<string> }>();
  const houseYear = new Map<string, { income: number; disbursement: number }>();
  for (const st of statements ?? []) {
    const year = String(st.period_start).slice(0, 4);
    const y = byYear.get(year) ?? { income: 0, expenses: 0, disbursement: 0, months: new Set() };
    y.income += Number(st.total_income); y.expenses += Number(st.total_expenses);
    y.disbursement += Number(st.disbursement); y.months.add(String(st.period_start));
    byYear.set(year, y);
    const key = `${st.property_id}|${year}`;
    const h = houseYear.get(key) ?? { income: 0, disbursement: 0 };
    h.income += Number(st.total_income); h.disbursement += Number(st.disbursement);
    houseYear.set(key, h);
  }
  const money = (n: number) => `$${n.toFixed(2)}`;
  const yearLines = [...byYear.entries()].sort().map(([year, y]) =>
    `- ${year} totals (${y.months.size} statement months): revenue/income ${money(y.income)}, expenses ${money(y.expenses)}, disbursements ${money(y.disbursement)}`);
  const currentYear = String(new Date().getFullYear());
  const houseYearLines = (properties ?? []).map((p: any) => {
    const h = houseYear.get(`${p.id}|${currentYear}`);
    return h ? `- ${p.address_line1} ${currentYear}: revenue ${money(h.income)}, disbursements ${money(h.disbursement)}` : null;
  }).filter(Boolean);
  return `Houses (${lines.length}):\n${lines.join('\n')}\n\nPortfolio statement totals by year:\n${yearLines.join('\n')}\n\nPer-house ${currentYear} totals:\n${houseYearLines.join('\n')}`;
}

// deno-lint-ignore no-explicit-any
async function categoryIds(supabase: any, name: string | null | undefined) {
  let categoryId = 15; // Other
  if (name) {
    const { data } = await supabase.from('irs_expense_categories')
      .select('id').ilike('name', String(name).trim()).maybeSingle();
    if (data?.id) categoryId = data.id;
  }
  const { data: sub } = await supabase.from('expense_subcategories')
    .select('id').eq('irs_category_id', categoryId).limit(1).maybeSingle();
  return { irs_category_id: categoryId, subcategory_id: sub?.id ?? null };
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
  if (webhookSecret && req.headers.get('x-telegram-bot-api-secret-token') !== webhookSecret) {
    return json({ error: 'bad secret' }, 401);
  }
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  if (!token) return json({ error: 'TELEGRAM_BOT_TOKEN not set' }, 500);
  const geminiKey = Deno.env.get('GEMINI_API_KEY')!;
  const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash';
  const allowedChats = new Set(
    (Deno.env.get('TELEGRAM_ALLOWED_CHAT_IDS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  );

  const update = await req.json().catch(() => null);

  // One-time setup: register this function as the Telegram webhook.
  // Guarded by the webhook-secret header check above.
  if (update?.setup === 'setWebhook') {
    const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://vmzmwdqnnnojzrjpdlnj.supabase.co/functions/v1/telegram-bot',
        secret_token: webhookSecret,
        allowed_updates: ['message'],
      }),
    });
    const data = await res.json().catch(() => ({}));
    return json({ setup: 'setWebhook', telegram_ok: data?.ok ?? false, description: data?.description ?? null });
  }
  const msg = update?.message ?? update?.edited_message;
  if (!msg?.chat?.id || !msg?.message_id) return json({ ok: true, ignored: 'no message' });

  const chatId = msg.chat.id;
  const text: string = msg.text ?? msg.caption ?? '';
  const senderName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ')
    || msg.from?.username || 'unknown';
  const fromBot = Boolean(msg.from?.is_bot);

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Store first, decide later. A redelivery (Telegram retry) or an edit
  // of an already-seen message must not file a second note/expense, so
  // check for the stored row before processing anything.
  const { data: alreadySeen } = await supabase.from('telegram_messages')
    .select('message_id').eq('chat_id', chatId).eq('message_id', msg.message_id).maybeSingle();
  if (alreadySeen) return json({ ok: true, stored: true, duplicate: true });
  await supabase.from('telegram_messages').upsert({
    chat_id: chatId,
    message_id: msg.message_id,
    sender_id: msg.from?.id ?? null,
    sender_name: senderName,
    text,
    is_bot: fromBot,
    raw: msg,
  }, { onConflict: 'chat_id,message_id', ignoreDuplicates: true });

  if (fromBot) return json({ ok: true, stored: true });
  if (!text && !msg.photo?.length) return json({ ok: true, stored: true });

  const reply = async (body: string) => {
    const sent = await telegram(token, 'sendMessage', {
      chat_id: chatId,
      text: body.slice(0, 4000),
      reply_to_message_id: msg.message_id,
    });
    const sentMsg = sent?.result;
    if (sentMsg?.message_id) {
      await supabase.from('telegram_messages').upsert({
        chat_id: chatId, message_id: sentMsg.message_id,
        sender_name: 'Dahl Heritage Assistant', text: body, is_bot: true, raw: sentMsg,
      }, { onConflict: 'chat_id,message_id', ignoreDuplicates: true });
    }
  };

  const command = text.trim().match(/^\/(\w+)(?:@\w+)?\b/)?.[1]?.toLowerCase();

  // Setup helper, available anywhere: reveals only the chat's own id.
  if (command === 'chatid' || command === 'start') {
    await reply(`This chat's id is ${chatId}. Add it to TELEGRAM_ALLOWED_CHAT_IDS and I'll start answering here. Until then I stay silent.`);
    return json({ ok: true, chatid: true });
  }

  if (!allowedChats.has(String(chatId))) return json({ ok: true, stored: true, allowed: false });

  // Receipt photo: extract and log as expense (direct if known person).
  if (msg.photo?.length) {
    try {
      const fileId = msg.photo[msg.photo.length - 1].file_id;
      const fileInfo = await telegram(token, 'getFile', { file_id: fileId });
      const filePath = fileInfo?.result?.file_path;
      if (!filePath) return json({ ok: true, stored: true, receipt: 'no-file' });
      const imgRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
      const bytes = new Uint8Array(await imgRes.arrayBuffer());
      let b64 = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        b64 += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      b64 = btoa(b64);
      const { data: properties } = await supabase
        .from('properties').select('id, address_line1').eq('is_active', true);
      const addresses = (properties ?? []).map((p: any) => p.address_line1);
      const gemRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [
              { text: `Is this a purchase receipt? Caption from sender: "${text}". Houses: ${addresses.join('; ')}. Return ONLY JSON: {"is_receipt":true,"store":"","total":0,"date":"YYYY-MM-DD or null","items":"<short professional summary of items>","property_address":"<exact address from list if caption/context names one, else null>","irs_category":"<one of: Advertising; Auto and travel; Cleaning and maintenance; Commissions; Insurance; Legal and other professional fees; Management fees; Mortgage interest paid to banks; Other interest; Repairs; Supplies; Taxes; Utilities; Depreciation expense or depletion; Other>","confidence":0.0}` },
              { inline_data: { mime_type: 'image/jpeg', data: b64 } },
            ]}],
            generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
          }) });
      const gemData = await gemRes.json();
      const receipt = JSON.parse(gemData?.candidates?.[0]?.content?.parts?.map((x: any) => x.text ?? '').join('') || '{}');
      if (!receipt.is_receipt || !(receipt.total > 0) || (receipt.confidence ?? 0) < 0.7) {
        return json({ ok: true, stored: true, receipt: 'not-confident' });
      }
      const propertyId = receipt.property_address
        ? (properties ?? []).find((p: any) => p.address_line1.toLowerCase() === String(receipt.property_address).toLowerCase())?.id ?? null
        : null;
      const { data: person } = msg.from?.id
        ? await supabase.from('telegram_people').select('user_id, display_name').eq('sender_id', msg.from.id).maybeSingle()
        : { data: null };
      const description = `${receipt.store ? receipt.store + ' — ' : ''}${receipt.items ?? 'Receipt'} (via Telegram)`;
      // Sanity checks before direct logging: a stray old, future-dated,
      // or duplicate receipt (a 2023 restaurant receipt logged fine in
      // testing) should queue for a human instead of landing straight
      // in Owed to family.
      const receiptDate = receipt.date ? new Date(`${receipt.date}T00:00:00Z`) : null;
      const ageDays = receiptDate && !Number.isNaN(receiptDate.getTime())
        ? (Date.now() - receiptDate.getTime()) / 86_400_000 : null;
      let reviewReason: string | null = null;
      if (ageDays === null) reviewReason = 'no readable date on the receipt';
      else if (ageDays < -1) reviewReason = `receipt is dated in the future (${receipt.date})`;
      else if (ageDays > 90) reviewReason = `receipt is over 90 days old (${receipt.date})`;
      if (!reviewReason && person?.user_id && receipt.date) {
        const { data: dupe } = await supabase.from('expenses').select('id')
          .eq('created_by', person.user_id).eq('amount', receipt.total)
          .eq('date', receipt.date).ilike('description', '%via Telegram%')
          .limit(1).maybeSingle();
        if (dupe) reviewReason = 'looks like a duplicate of an expense already logged';
      }
      if (person?.user_id && !reviewReason) {
        const { data: expense, error: expenseError } = await supabase.from('expenses').insert({
          date: receipt.date ?? new Date().toISOString().slice(0, 10),
          amount: receipt.total, description, property_id: propertyId,
          status: 'approved', created_by: person.user_id,
          ...(await categoryIds(supabase, receipt.irs_category)),
        }).select('id').single();
        if (expenseError || !expense?.id) {
          // Never lose a receipt silently (the first test receipt failed
          // to insert and nobody would have known): queue it instead.
          console.error('receipt expense insert failed', String(expenseError?.message ?? 'no row').slice(0, 200));
          reviewReason = 'the expense could not be saved automatically';
        } else {
          const path = `receipts/${expense.id}.jpg`;
          await supabase.storage.from('documents').upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
          await supabase.from('expense_evidence').insert({
            expense_id: expense.id, storage_path: path, file_name: 'receipt.jpg',
            mime_type: 'image/jpeg', uploaded_by: person.user_id,
          });
          return json({ ok: true, filed: 'receipt-expense', amount: receipt.total });
        }
      }
      await supabase.from('inbox_items').insert({
        kind: 'telegram_expense',
        title: `Receipt — $${receipt.total}${receipt.store ? ' at ' + receipt.store : ''}`,
        detail: `${senderName} sent a receipt photo in Telegram: ${receipt.items ?? ''} ($${receipt.total}${receipt.date ? ', ' + receipt.date : ''}). ${reviewReason ? `Queued for review because ${reviewReason}.` : 'Confirm who paid and log it under Owed to family.'}`,
        property_id: propertyId,
        payload: { amount: receipt.total, sender: senderName, chat_id: chatId, message_id: msg.message_id, store: receipt.store ?? null, date: receipt.date ?? null, irs_category: receipt.irs_category ?? null, review_reason: reviewReason },
      });
      return json({ ok: true, filed: 'receipt-inbox', amount: receipt.total, review_reason: reviewReason });
    } catch (err) {
      console.error('receipt error', String(err).slice(0, 300));
      return json({ ok: true, stored: true, receipt: 'error' });
    }
  }

  // Was the bot called on?
  let botUsername = Deno.env.get('TELEGRAM_BOT_USERNAME') ?? '';
  if (!botUsername) {
    try {
      const me = await telegram(token, 'getMe', {});
      botUsername = me?.result?.username ?? '';
    } catch { /* mention detection falls back to commands/replies */ }
  }
  const mentioned = botUsername !== '' && text.toLowerCase().includes(`@${botUsername.toLowerCase()}`);
  const repliedToBot = Boolean(msg.reply_to_message?.from?.is_bot);
  const calledOn = mentioned || repliedToBot
    || ['ask', 'catchup', 'summary', 'help'].includes(command ?? '');

  try {
    if (calledOn) {
      if (command === 'help') {
        await reply('I read along silently and only speak when called on. @mention me, reply to me, or use /ask <question>. /catchup summarizes recent chat. Mention a house with a note or a purchase and I file it quietly.');
        return json({ ok: true, replied: 'help' });
      }
      const { data: recent } = await supabase
        .from('telegram_messages')
        .select('sender_name, text, created_at')
        .eq('chat_id', chatId)
        .order('created_at', { ascending: false })
        .limit(40);
      const history = (recent ?? []).reverse()
        .map((m: any) => `${m.sender_name}: ${m.text}`).join('\n');
      const question = command === 'catchup' || command === 'summary'
        ? 'Summarize what has been discussed in this chat recently: decisions, open items, anything about specific houses. Be brief.'
        : text.replace(/^\/ask(?:@\w+)?\s*/i, '').replace(new RegExp(`@${botUsername}`, 'ig'), '').trim()
          || 'Answer based on the recent chat.';
      const answer = await geminiText(geminiKey, model,
        `You are the Dahl Heritage Homes assistant in a Telegram group of the three siblings who own ~12 rental houses in Yukon, Oklahoma, managed by Momentum Real Estate. Answer plainly and briefly (a few sentences unless asked for detail). Never invent figures; if the data below does not answer it, say so.\n\n${await businessContext(supabase)}\n\nRecent group chat:\n${history}\n\nQuestion from ${senderName}: ${question}`);
      await reply(answer.trim() || "I couldn't come up with an answer to that — try rephrasing?");
      return json({ ok: true, replied: true });
    }

    // Not called on: stay silent, but file clear house facts quietly.
    const { data: properties } = await supabase
      .from('properties').select('id, address_line1').eq('is_active', true);
    const addresses = (properties ?? []).map((p: any) => p.address_line1);
    const classified = JSON.parse(await geminiText(geminiKey, model,
      `A sibling in a rental-home business group chat wrote: "${text}" (from ${senderName}).
The houses are: ${addresses.join('; ')}.
Return ONLY JSON: {"kind":"note|expense|none","property_address":"<exact address from list or null>","amount":0,"confidence":0.0,"title":"<short plain professional title; no profanity, slang, or editorializing>","irs_category":"<one of: Advertising; Auto and travel; Cleaning and maintenance; Commissions; Insurance; Legal and other professional fees; Management fees; Mortgage interest paid to banks; Other interest; Repairs; Supplies; Taxes; Utilities; Depreciation expense or depletion; Other; only for expenses>","note":"<the fact rewritten as a professional, neutral note suitable for a business record; no profanity, slang, or editorializing; keep specifics like dates, amounts, names of parts>"}
kind "expense" only if they clearly say they bought/paid for something for a house, with an amount. kind "note" only if it is a concrete fact about a specific house worth keeping (damage, repair, tenant, appliance). Ordinary chat, questions, and opinions are "none".`, true));
    const propertyId = classified.property_address
      ? (properties ?? []).find((p: any) =>
          p.address_line1.toLowerCase() === String(classified.property_address).toLowerCase())?.id ?? null
      : null;
    // Professional records only: never fall back to the raw chat text,
    // which can be salty. If the classifier gave no clean rewrite, file
    // nothing (the raw message is still in the private message log).
    const cleanNote = String(classified.note ?? '').trim();
    const cleanTitle = String(classified.title ?? '').trim();
    if ((classified.confidence ?? 0) >= 0.85 && propertyId && classified.kind === 'note') {
      const content = cleanNote || cleanTitle;
      if (!content) return json({ ok: true, stored: true, filed: 'none' });
      await supabase.from('notes').insert({
        property_id: propertyId,
        content: `${content} (via Telegram, ${senderName})`,
        created_by_email: null,
      });
      return json({ ok: true, filed: 'note' });
    }
    if ((classified.confidence ?? 0) >= 0.85 && propertyId && classified.kind === 'expense' && classified.amount > 0) {
      // Known person (mapped Telegram id) -> log straight to Owed to family.
      const { data: person } = msg.from?.id
        ? await supabase.from('telegram_people').select('user_id, display_name').eq('sender_id', msg.from.id).maybeSingle()
        : { data: null };
      if (person?.user_id) {
        const { error: expenseError } = await supabase.from('expenses').insert({
          date: new Date().toISOString().slice(0, 10),
          amount: classified.amount,
          description: `${cleanTitle || cleanNote || `Purchase for ${classified.property_address}`} (via Telegram)`,
          property_id: propertyId,
          status: 'approved',
          created_by: person.user_id,
          ...(await categoryIds(supabase, classified.irs_category)),
        });
        if (!expenseError) {
          return json({ ok: true, filed: 'expense-direct', person: person.display_name });
        }
        // Fall through to the Inbox card below rather than losing it.
        console.error('telegram expense insert failed', String(expenseError.message).slice(0, 200));
      }
      await supabase.from('inbox_items').insert({
        kind: 'telegram_expense',
        title: cleanTitle || `Possible expense — ${classified.property_address}`,
        detail: `${senderName} reported a purchase in Telegram: ${cleanNote || cleanTitle || 'house purchase'} ($${classified.amount}, ${classified.property_address}). Confirm who paid and log it under Owed to family.`,
        property_id: propertyId,
        payload: { amount: classified.amount, sender: senderName, chat_id: chatId, message_id: msg.message_id },
      });
      return json({ ok: true, filed: 'expense-inbox' });
    }
    return json({ ok: true, stored: true, filed: 'none' });
  } catch (err) {
    // Never make Telegram retry-storm us; the message is already stored.
    console.error('telegram-bot error', String(err).slice(0, 300));
    return json({ ok: true, error: String(err).slice(0, 200) });
  }
});
