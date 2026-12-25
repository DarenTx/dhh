// Telegram group assistant for Dahl Heritage Homes.
//
// Behaviour (agreed 2026-12-19): the bot sits in the siblings' Telegram
// group, reads along silently, and only speaks when called on — an
// @mention, a reply to one of its messages, or /ask, /catchup, /help.
// Everything it can see is stored in telegram_messages first, so nothing
// is lost even if classification/answering fails. Clear house notes are
// filed to the house and clear tenant facts to the tenant (notes.tenant_id,
// even though the app UI does not display tenant notes yet); possible
// expenses go to the app Inbox for one-tap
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
//   TELEGRAM_STAGING_CHAT_IDS comma-separated chat ids in shadow mode:
//                             classification/answers run, but filing is
//                             dry-run into telegram_staging_events with a
//                             "[STAGING] Would file: ..." reply. Never add
//                             a staging chat to the allowed list instead —
//                             that grants full production filing.
//   TELEGRAM_BOT_USERNAME     optional; otherwise resolved via getMe
//   GEMINI_API_KEY / GEMINI_MODEL  same as the other functions
//
// Deploy with JWT verification OFF (Telegram cannot send a Supabase JWT);
// the webhook secret is the authentication. See docs/telegram-bot.md.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { matchTenant, resolveTenantNoteTarget, TenantRosterEntry } from './tenant-match.ts';
import { CATCHUP_MESSAGE_CAP, parseCatchupWindow } from './catchup.ts';
import { parseClassifiedFacts, stripPastHouseLabel } from './facts.ts';
import {
  createProductionSink,
  createStagingSink,
  FilingSink,
  parseChatIds,
  resolveChatMode,
  stagingSummaryReply,
  StagingSink,
  miniAppButton,
  miniAppIntent,
} from './staging.ts';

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

// --- Answering via Gemini tool calling (ported from ask-ai) ---
// The model never touches the database directly; it calls these read-only
// tools, which query with the service-role client. The chat is allowlisted
// siblings only (checked before this runs), so no per-caller RLS scoping.
// Totals are precomputed server-side: models sum long row lists unreliably.
const ANSWER_TOOLS = [
  {
    name: 'query_properties',
    description: 'List rental properties (address, beds/baths, sqft, year built). Combine with query_leases for rented/vacant.',
    parameters: { type: 'OBJECT', properties: {
      address_contains: { type: 'STRING', description: 'Part of address, e.g. "3rd" or "Greenwood"' },
    } },
  },
  {
    name: 'query_leases',
    description: 'Leases with property, rent, deposit, start/end dates, status, tenant names. Use for rent, expirations, who rents a house, occupancy (active lease = rented).',
    parameters: { type: 'OBJECT', properties: {
      address_contains: { type: 'STRING' },
      status: { type: 'STRING', description: 'active or inactive' },
    } },
  },
  {
    name: 'query_monthly_statements',
    description: 'Management-company monthly statements per house: rent collected, other income, total income (revenue), management fee, expenses, disbursement. Use for revenue/income totals, who paid or did not pay, trends. Returns precomputed totals_by_property and grand_totals — use those for sums.',
    parameters: { type: 'OBJECT', properties: {
      address_contains: { type: 'STRING' },
      year: { type: 'INTEGER', description: 'e.g. 2026' },
      month: { type: 'INTEGER', description: '1-12' },
    } },
  },
  {
    name: 'query_expenses',
    description: 'Recorded family expenses: date, amount, title (short label), description (full details), IRS category, property, who paid, reimbursed or still owed. Returns precomputed totals including unreimbursed (owed to family) total.',
    parameters: { type: 'OBJECT', properties: {
      address_contains: { type: 'STRING' },
      year: { type: 'INTEGER' },
      search: { type: 'STRING', description: 'Search in title/description' },
      unreimbursed_only: { type: 'BOOLEAN', description: 'Only expenses still owed to family' },
    } },
  },
  {
    name: 'query_bank_transactions',
    description: 'Relay bank transactions (Profit First accounts). Amount sign: positive = money out, negative = money in. Returns precomputed money_in / money_out totals. Use for deposits, balances activity, whether a payment landed.',
    parameters: { type: 'OBJECT', properties: {
      search: { type: 'STRING', description: 'Search name/merchant' },
      year: { type: 'INTEGER' },
      month: { type: 'INTEGER', description: '1-12' },
    } },
  },
  {
    name: 'query_market_values',
    description: 'Zillow market value history per house with latest value per house and portfolio total precomputed.',
    parameters: { type: 'OBJECT', properties: {
      address_contains: { type: 'STRING' },
    } },
  },
  {
    name: 'query_documents',
    description: 'Filed documents (leases, invoices, inspections, insurance...): title, property, date. Mention titles in the answer; Telegram cannot show the files.',
    parameters: { type: 'OBJECT', properties: {
      address_contains: { type: 'STRING' },
      search: { type: 'STRING' },
    } },
  },
  {
    name: 'query_notes',
    description: 'Family notes attached to properties and to tenants, newest first. Use tenant_contains when asked about a specific tenant.',
    parameters: { type: 'OBJECT', properties: {
      address_contains: { type: 'STRING' },
      tenant_contains: { type: 'STRING' },
      search: { type: 'STRING' },
    } },
  },
  {
    name: 'query_inspections',
    description: 'Property inspections: house, type, date, rooms, flagged concerns with descriptions.',
    parameters: { type: 'OBJECT', properties: {
      address_contains: { type: 'STRING' },
    } },
  },
];

// deno-lint-ignore no-explicit-any
async function runAnswerTool(supabase: any, name: string, args: Record<string, unknown>): Promise<unknown> {
  const addr = args.address_contains as string | undefined;
  const propertyIds = async (): Promise<string[] | null> => {
    if (!addr) return null;
    const { data } = await supabase.from('properties').select('id').ilike('address_line1', `%${addr}%`);
    return (data ?? []).map((p: { id: string }) => p.id);
  };
  const round2 = (n: number) => Math.round(n * 100) / 100;
  switch (name) {
    case 'query_properties': {
      let q = supabase.from('properties')
        .select('address_line1, city, state, zip, bedrooms, bathrooms, square_footage, year_built, is_active')
        .order('address_line1');
      if (addr) q = q.ilike('address_line1', `%${addr}%`);
      const { data, error } = await q;
      return error ? { error: error.message } : { properties: data, count: data?.length ?? 0 };
    }
    case 'query_leases': {
      const ids = await propertyIds();
      let q = supabase.from('leases')
        .select('start_date, end_date, monthly_rent, security_deposit, status, property:properties(address_line1), lease_tenants(tenant:tenants(first_name, last_name))')
        .eq('is_active', true).order('start_date', { ascending: false }).limit(60);
      if (ids) q = q.in('property_id', ids);
      if (args.status) q = q.eq('status', args.status as string);
      const { data, error } = await q;
      return error ? { error: error.message } : { leases: data };
    }
    case 'query_monthly_statements': {
      const ids = await propertyIds();
      let q = supabase.from('monthly_statements')
        .select('period_start, rent_collected, other_income, total_income, management_fee, other_expenses, total_expenses, disbursement, property:properties(address_line1)')
        .eq('is_active', true).order('period_start').limit(300);
      if (ids) q = q.in('property_id', ids);
      if (args.year) {
        const y = Number(args.year);
        q = q.gte('period_start', `${y}-01-01`).lte('period_start', `${y}-12-31`);
      }
      if (args.month) {
        const m = String(Number(args.month)).padStart(2, '0');
        const y = Number(args.year ?? new Date().getFullYear());
        q = q.gte('period_start', `${y}-${m}-01`).lte('period_start', `${y}-${m}-28`);
      }
      const { data, error } = await q;
      if (error) return { error: error.message };
      const byProperty = new Map<string, Record<string, number>>();
      const grand: Record<string, number> = { rent_collected: 0, other_income: 0, total_income: 0, total_expenses: 0, disbursement: 0, statement_rows: 0 };
      for (const row of data ?? []) {
        const pname = (row as any).property?.address_line1 ?? 'Unknown';
        const t = byProperty.get(pname) ?? { rent_collected: 0, other_income: 0, total_income: 0, total_expenses: 0, disbursement: 0, months: 0 };
        for (const k of ['rent_collected', 'other_income', 'total_income', 'total_expenses', 'disbursement']) {
          const v = Number((row as any)[k] ?? 0);
          t[k] = round2(t[k] + v); grand[k] = round2(grand[k] + v);
        }
        t.months += 1; grand.statement_rows += 1;
        byProperty.set(pname, t);
      }
      return { statements: data, totals_by_property: Object.fromEntries(byProperty), grand_totals: grand,
        note: 'Use totals_by_property and grand_totals for any sums. Do not add up statement rows yourself.' };
    }
    case 'query_expenses': {
      const ids = await propertyIds();
      let q = supabase.from('expenses')
        .select('date, amount, title, description, status, reimbursed_at, created_by, property:properties(address_line1), category:irs_expense_categories(name)')
        .eq('is_active', true).order('date', { ascending: false }).limit(200);
      if (ids) q = q.in('property_id', ids);
      if (args.year) {
        const y = Number(args.year);
        q = q.gte('date', `${y}-01-01`).lte('date', `${y}-12-31`);
      }
      if (args.search) q = q.or(`title.ilike.%${args.search}%,description.ilike.%${args.search}%`);
      if (args.unreimbursed_only) q = q.is('reimbursed_at', null);
      const { data, error } = await q;
      if (error) return { error: error.message };
      const { data: roles } = await supabase.from('user_roles').select('user_id, email');
      const emailById = new Map((roles ?? []).map((r: any) => [r.user_id, r.email]));
      let total = 0, owedTotal = 0, owedCount = 0;
      const owedByPerson = new Map<string, number>();
      const expenses = (data ?? []).map((e: any) => {
        const amt = Number(e.amount ?? 0);
        total = round2(total + amt);
        if (!e.reimbursed_at) {
          owedTotal = round2(owedTotal + amt); owedCount += 1;
          const who = emailById.get(e.created_by) ?? 'unknown';
          owedByPerson.set(who, round2((owedByPerson.get(who) ?? 0) + amt));
        }
        return { ...e, paid_by: emailById.get(e.created_by) ?? null, created_by: undefined };
      });
      return { expenses, totals: { total, count: expenses.length, unreimbursed_total: owedTotal, unreimbursed_count: owedCount, owed_by_person_email: Object.fromEntries(owedByPerson) },
        note: 'Use totals for sums; do not add up expense rows yourself.' };
    }
    case 'query_bank_transactions': {
      let q = supabase.from('bank_transactions')
        .select('date, name, merchant_name, amount, pending, account_name, account_mask, category')
        .eq('is_active', true).order('date', { ascending: false }).limit(300);
      if (args.search) q = q.or(`name.ilike.%${args.search}%,merchant_name.ilike.%${args.search}%`);
      if (args.year) {
        const y = Number(args.year);
        q = q.gte('date', `${y}-01-01`).lte('date', `${y}-12-31`);
      }
      if (args.month) {
        const m = String(Number(args.month)).padStart(2, '0');
        const y = Number(args.year ?? new Date().getFullYear());
        q = q.gte('date', `${y}-${m}-01`).lte('date', `${y}-${m}-28`);
      }
      const { data, error } = await q;
      if (error) return { error: error.message };
      let moneyIn = 0, moneyOut = 0;
      for (const t of data ?? []) {
        const amt = Number((t as any).amount ?? 0);
        if (amt < 0) moneyIn = round2(moneyIn - amt); else moneyOut = round2(moneyOut + amt);
      }
      return { transactions: data, totals: { money_in: moneyIn, money_out: moneyOut, count: data?.length ?? 0 },
        note: 'Amount sign: positive = money out, negative = money in. Use totals for sums.' };
    }
    case 'query_market_values': {
      const ids = await propertyIds();
      let q = supabase.from('property_market_values')
        .select('value_date, market_value, source, property:properties(address_line1)')
        .order('value_date', { ascending: false }).limit(200);
      if (ids) q = q.in('property_id', ids);
      const { data, error } = await q;
      if (error) return { error: error.message };
      const latest = new Map<string, any>();
      for (const row of data ?? []) {
        const pname = (row as any).property?.address_line1 ?? 'Unknown';
        if (!latest.has(pname)) latest.set(pname, row);
      }
      let portfolio = 0;
      for (const row of latest.values()) portfolio = round2(portfolio + Number(row.market_value ?? 0));
      return { history: data, latest_by_property: Object.fromEntries(latest), latest_portfolio_total: portfolio,
        note: 'Use latest_portfolio_total for the portfolio sum.' };
    }
    case 'query_documents': {
      const ids = await propertyIds();
      let q = supabase.from('documents')
        .select('title, description, created_at, property:properties(address_line1)')
        .eq('is_active', true).order('created_at', { ascending: false }).limit(40);
      if (ids) q = q.in('property_id', ids);
      if (args.search) q = q.or(`title.ilike.%${args.search}%,description.ilike.%${args.search}%`);
      const { data, error } = await q;
      if (error) return { error: error.message };
      return { documents: (data ?? []).map((d: any) => ({
        title: d.title, description: d.description, created_at: d.created_at,
        property: d.property?.address_line1 ?? null,
      })) };
    }
    case 'query_notes': {
      const ids = await propertyIds();
      let q = supabase.from('notes')
        .select('content, created_at, property:properties(address_line1), tenant:tenants(first_name, last_name)')
        .eq('is_active', true).order('created_at', { ascending: false }).limit(40);
      if (ids) q = q.in('property_id', ids);
      if (args.tenant_contains) {
        const term = String(args.tenant_contains).replace(/[%_,()]/g, ' ').trim();
        const { data: tenants } = await supabase.from('tenants')
          .select('id')
          .or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%`);
        q = q.in('tenant_id', (tenants ?? []).map((t: any) => t.id));
      }
      if (args.search) q = q.ilike('content', `%${args.search}%`);
      const { data, error } = await q;
      if (error) return { error: error.message };
      return { notes: (data ?? []).map((n: any) => ({
        content: n.content, created_at: n.created_at,
        property: n.property?.address_line1 ?? null,
        tenant: n.tenant ? `${n.tenant.first_name} ${n.tenant.last_name}` : null,
      })) };
    }
    case 'query_inspections': {
      const ids = await propertyIds();
      let q = supabase.from('inspections')
        .select('title, inspection_type, created_at, property:properties(address_line1), inspection_rooms(display_name), inspection_photos(description, is_flagged)')
        .eq('is_active', true).order('created_at', { ascending: false }).limit(20);
      if (ids) q = q.in('property_id', ids);
      const { data, error } = await q;
      if (error) return { error: error.message };
      return { inspections: (data ?? []).map((i: any) => ({
        title: i.title, type: i.inspection_type, date: i.created_at,
        property: i.property?.address_line1 ?? null,
        rooms: (i.inspection_rooms ?? []).map((r: any) => r.display_name),
        photo_count: (i.inspection_photos ?? []).length,
        flagged_concerns: (i.inspection_photos ?? []).filter((p: any) => p.is_flagged).map((p: any) => p.description),
      })) };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}

async function answerWithTools(
  // deno-lint-ignore no-explicit-any
  supabase: any, apiKey: string, model: string,
  question: string, history: string, senderName: string,
): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  const system = `You are the Dahl Heritage Homes assistant in a Telegram group of the three siblings who own about 12 rental houses in Yukon, Oklahoma, managed by Momentum Real Estate. Today is ${today}.

Answer using the tools to query the real database — do not rely on memory for figures. Never invent numbers, dates, tenants, or documents; if the data does not answer the question, say so plainly. Use precomputed totals from tool results for sums; never add up long row lists yourself. Money is USD.

Guidance:
- Occupancy: rented = has an active lease; vacant otherwise. 1002 Elm is no longer owned (deactivated); exclude it unless asked specifically.
- Monthly statements: total_income is revenue collected that month; disbursement is what owners received after expenses. A house "didn't pay" if total_income is 0 or far below usual rent.
- Bank amounts: positive = money out, negative = money in.
- Keep answers plain and brief for Telegram: a few sentences or a short list, no tables, no markdown headings. Mention the source briefly when useful (e.g. "from Momentum's December statement").
- You are read-only in conversation: filing notes/expenses happens silently from ordinary chat, not on request here.`;

  const contents: unknown[] = [{
    role: 'user',
    parts: [{ text: `Recent group chat:\n${history}\n\nQuestion from ${senderName}: ${question}` }],
  }];

  for (let round = 0; round < 8; round++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          tools: [{ functionDeclarations: ANSWER_TOOLS }],
          generationConfig: { temperature: 0.2 },
        }),
      },
    );
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts ?? [];
    const calls = parts.filter((p: Record<string, unknown>) => p.functionCall);
    if (!calls.length) {
      const answer = parts.map((p: { text?: string }) => p.text ?? '').join('').trim();
      if (!answer && round < 7) {
        contents.push({ role: 'model', parts: [{ text: '(no answer yet)' }] });
        contents.push({ role: 'user', parts: [{ text: 'Please give your final answer now, based on the tool results above.' }] });
        continue;
      }
      return answer;
    }
    contents.push({ role: 'model', parts });
    const responses = [];
    for (const call of calls) {
      const { name, args } = call.functionCall;
      const result = await runAnswerTool(supabase, name, args ?? {});
      responses.push({ functionResponse: { name, response: { result } } });
    }
    contents.push({ role: 'user', parts: responses });
  }
  return 'That took too many steps — try asking a narrower question.';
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

// IRS standard mileage rates — keep in sync with MILEAGE_RATES in
// src/app/core/config.ts (edge functions can't import app code).
const MILEAGE_RATES = [
  { from: '2026-01-01', rate: 0.725 },
  { from: '2026-07-01', rate: 0.76 },
];
function mileageRateForDate(date: string): number {
  let rate = MILEAGE_RATES[0].rate;
  for (const entry of MILEAGE_RATES) if (date >= entry.from) rate = entry.rate;
  return rate;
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
  const allowedChats = parseChatIds(Deno.env.get('TELEGRAM_ALLOWED_CHAT_IDS'));
  const stagingChats = parseChatIds(Deno.env.get('TELEGRAM_STAGING_CHAT_IDS'));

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

  const reply = async (body: string, replyMarkup?: unknown) => {
    const sent = await telegram(token, 'sendMessage', {
      chat_id: chatId,
      text: body.slice(0, 4000),
      reply_to_message_id: msg.message_id,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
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
  const mode = resolveChatMode(chatId, allowedChats, stagingChats);
  const stagingSink: StagingSink | null =
    mode === 'staging' ? createStagingSink(supabase, chatId, msg.message_id) : null;
  const sink: FilingSink = stagingSink ?? createProductionSink(supabase);
  const stagingPrefix = mode === 'staging' ? '[STAGING] ' : '';

  // Group -> supergroup migration: Telegram sends migrate_to_chat_id in
  // the old chat and migrate_from_chat_id in the new one. The chat id
  // changes, so the secret lists must be updated to the new id or the
  // group silently drops to store-only.
  if (msg.migrate_to_chat_id || msg.migrate_from_chat_id) {
    console.log(
      'telegram chat migration',
      JSON.stringify({
        chat_id: chatId,
        migrate_to: msg.migrate_to_chat_id ?? null,
        migrate_from: msg.migrate_from_chat_id ?? null,
        mode,
      }),
    );
    if (msg.migrate_from_chat_id && mode !== 'store-only') {
      await reply(
        `${stagingPrefix}This group migrated from chat ${msg.migrate_from_chat_id} to ${chatId}. ` +
          'Make sure the new id is the one in the TELEGRAM_ALLOWED_CHAT_IDS / ' +
          'TELEGRAM_STAGING_CHAT_IDS secrets.',
      ).catch(() => {});
    }
    return json({
      ok: true,
      stored: true,
      migrated_to: msg.migrate_to_chat_id ?? null,
      migrated_from: msg.migrate_from_chat_id ?? null,
      mode,
    });
  }
  if (!text && !msg.photo?.length) return json({ ok: true, stored: true });

  // Setup helper, available anywhere: reveals only the chat's own id.
  if (command === 'chatid' || command === 'start') {
    await reply(
      mode === 'staging'
        ? `[STAGING] This chat's id is ${chatId}. It is in shadow mode: I classify and answer, but filing is dry-run only and nothing is written to real records.`
        : `This chat's id is ${chatId}. Add it to TELEGRAM_ALLOWED_CHAT_IDS and I'll start answering here. Until then I stay silent.`,
    );
    return json({ ok: true, chatid: true, mode });
  }

  // Mini App entry point, environment-aware: staging group opens the
  // staging Mini App, family group/private open production. Private
  // chat: native web_app button. Group: URL button to the direct link
  // (web_app buttons are private-only); staging adds startapp=staging
  // and the production page redirects to staging, hash preserved.
  // This message can be pinned at the top of the group.
  if (command === 'app' && mode !== 'store-only') {
    const isPrivate = (msg.chat as { type?: string } | undefined)?.type === 'private';
    const button = miniAppButton(mode, isPrivate);
    // Server-side staging intent: the client dropped startapp=staging
    // in the 2026-12-24 live test, so telegram-auth needs this record
    // to redirect production -> staging. Best-effort; the button is
    // sent either way.
    const intent = miniAppIntent(mode, msg.from?.id);
    if (intent?.kind === 'set-staging') {
      const { error } = await supabase
        .from('telegram_mini_app_intents')
        .upsert(intent.row, { onConflict: 'telegram_user_id' });
      if (error) console.error('mini app intent set failed', error.message);
    } else if (intent?.kind === 'clear') {
      // Only the staging intent is cleared here: a statement
      // 'money-YYYY-MM' intent seeded by the announcement must
      // survive an /app so the next open still lands on the numbers.
      const { error } = await supabase
        .from('telegram_mini_app_intents')
        .delete()
        .eq('telegram_user_id', msg.from.id)
        .eq('target', 'staging');
      if (error) console.error('mini app intent clear failed', error.message);
    }
    await reply(
      `${stagingPrefix}Tap to open the pocket app — houses, money, and owed to family, signed in as you.`,
      { inline_keyboard: [[button]] },
    );
    return json({ ok: true, app: true, mode });
  }

  if (mode === 'store-only') return json({ ok: true, stored: true, allowed: false });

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
        .from('properties').select('id, address_line1, is_active').order('address_line1');
      const addresses = (properties ?? []).map((p: any) =>
        p.is_active ? p.address_line1 : `${p.address_line1} (past house, sold/inactive)`);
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
        if (stagingSink) {
          await reply('[STAGING] Would not file that photo: not a confident receipt reading. Nothing was written to real records.');
        }
        return json({ ok: true, stored: true, receipt: 'not-confident', mode });
      }
      const propertyId = receipt.property_address
        ? (properties ?? []).find((p: any) => p.address_line1.toLowerCase() ===
            stripPastHouseLabel(String(receipt.property_address)).toLowerCase())?.id ?? null
        : null;
      const { data: person } = msg.from?.id
        ? await supabase.from('telegram_people').select('user_id, display_name').eq('sender_id', msg.from.id).maybeSingle()
        : { data: null };
      const receiptTitle = `${receipt.store ? receipt.store + ' — ' : ''}${receipt.items ?? 'Receipt'}`.slice(0, 120);
      const description = `${receipt.items ?? 'Receipt'}${receipt.store ? ' at ' + receipt.store : ''} (via Telegram)`;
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
        const filedExpense = await sink.expense(
          {
            date: receipt.date ?? new Date().toISOString().slice(0, 10),
            amount: receipt.total, title: receiptTitle, description, property_id: propertyId,
            status: 'approved', created_by: person.user_id,
            ...(await categoryIds(supabase, receipt.irs_category)),
          },
          `a receipt expense of $${receipt.total}${receipt.store ? ' at ' + receipt.store : ''} under Owed to family`,
          { returnId: true },
        );
        if (filedExpense.error || !filedExpense.id) {
          // Never lose a receipt silently (the first test receipt failed
          // to insert and nobody would have known): queue it instead.
          console.error('receipt expense insert failed', String(filedExpense.error ?? 'no row').slice(0, 200));
          reviewReason = 'the expense could not be saved automatically';
        } else {
          await sink.receiptEvidence(
            filedExpense.id,
            bytes,
            person.user_id,
            'the receipt photo as expense evidence',
          );
          if (stagingSink) await reply(stagingSummaryReply(stagingSink.summaries));
          return json({ ok: true, filed: 'receipt-expense', amount: receipt.total, mode });
        }
      }
      await sink.inbox({
        kind: 'telegram_expense',
        title: `Receipt — $${receipt.total}${receipt.store ? ' at ' + receipt.store : ''}`,
        detail: `${senderName} sent a receipt photo in Telegram: ${receipt.items ?? ''} ($${receipt.total}${receipt.date ? ', ' + receipt.date : ''}). ${reviewReason ? `Queued for review because ${reviewReason}.` : 'Confirm who paid and log it under Owed to family.'}`,
        property_id: propertyId,
        payload: { amount: receipt.total, sender: senderName, chat_id: chatId, message_id: msg.message_id, store: receipt.store ?? null, date: receipt.date ?? null, irs_category: receipt.irs_category ?? null, review_reason: reviewReason },
      }, `an Inbox card for a $${receipt.total} receipt${reviewReason ? ` (queued because ${reviewReason})` : ''}`);
      if (stagingSink) await reply(stagingSummaryReply(stagingSink.summaries));
      return json({ ok: true, filed: 'receipt-inbox', amount: receipt.total, review_reason: reviewReason, mode });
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
        await reply(stagingPrefix + 'I read along silently and only speak when called on. @mention me, reply to me, or use /ask <question>. /catchup summarizes the last 7 days of chat — add a window like /catchup 24h, /catchup 3d, or /catchup 2w for a different span. Mention a house with a note or a purchase and I file it quietly.');
        return json({ ok: true, replied: 'help' });
      }
      const isCatchup = command === 'catchup' || command === 'summary';
      const window = isCatchup ? parseCatchupWindow(text) : null;
      let query = supabase
        .from('telegram_messages')
        .select('sender_name, text, created_at')
        .eq('chat_id', chatId)
        .order('created_at', { ascending: false });
      // /catchup covers a time window (default 7 days, /catchup 3d etc.),
      // keeping the newest CATCHUP_MESSAGE_CAP messages; fetch one extra
      // row so truncation can be noted in the prompt. Other call-ons keep
      // the old last-40 context.
      query = window
        ? query.gte('created_at', new Date(Date.now() - window.ms).toISOString())
            .limit(CATCHUP_MESSAGE_CAP + 1)
        : query.limit(40);
      const { data: recent } = await query;
      const truncated = window !== null && (recent ?? []).length > CATCHUP_MESSAGE_CAP;
      const kept = (recent ?? []).slice(0, window ? CATCHUP_MESSAGE_CAP : 40).reverse();
      const history = kept
        .map((m: any) => `[${String(m.created_at).slice(0, 10)}] ${m.sender_name}: ${m.text}`)
        .join('\n');
      const question = window
        ? `Summarize what has been discussed in this chat over ${window.label}. ` +
          'Group by house or topic; cover decisions, open items, and anything about specific houses; ' +
          'say who said what where it matters, and use the message dates to say when. Be brief.' +
          (truncated
            ? ` Note: there were more than ${CATCHUP_MESSAGE_CAP} messages in that window; ` +
              'only the most recent ones are shown, so say the summary covers the latest part of the window.'
            : '')
        : text.replace(/^\/ask(?:@\w+)?\s*/i, '').replace(new RegExp(`@${botUsername}`, 'ig'), '').trim()
          || 'Answer based on the recent chat.';
      const answer = await answerWithTools(supabase, geminiKey, model, question, history, senderName);
      await reply(stagingPrefix + (answer.trim() || "I couldn't come up with an answer to that — try rephrasing?"));
      return json({ ok: true, replied: true, mode });
    }

    // Not called on: stay silent, but file clear house/tenant facts quietly.
    // Past houses (sold/inactive) are included, labelled as such, so a
    // mention of e.g. 1002 Elm still accrues history there; the classifier
    // only picks one when the message explicitly names it.
    const { data: properties } = await supabase
      .from('properties').select('id, address_line1, is_active').order('address_line1');
    const addresses = (properties ?? []).map((p: any) =>
      p.is_active ? p.address_line1 : `${p.address_line1} (past house, sold/inactive)`);
    // Current tenants, so tenant facts can be matched to exactly one person.
    const { data: activeLeases } = await supabase.from('leases')
      .select('id, property_id, lease_tenants(tenant:tenants(id, first_name, last_name, is_active))')
      .eq('status', 'active');
    const roster: TenantRosterEntry[] = [];
    for (const lease of activeLeases ?? []) {
      for (const lt of (lease as any).lease_tenants ?? []) {
        const t = lt.tenant;
        if (t?.id && t.is_active !== false) {
          roster.push({
            tenantId: t.id, firstName: t.first_name, lastName: t.last_name,
            propertyId: lease.property_id, leaseId: lease.id,
          });
        }
      }
    }
    const addressOf = (propertyId: string) =>
      (properties ?? []).find((p: any) => p.id === propertyId)?.address_line1 ?? 'unknown house';
    const tenantList = roster
      .map((t) => `${t.firstName} ${t.lastName} (${addressOf(t.propertyId)})`).join('; ');
    // One message often carries several facts about several houses
    // ("524 transfer… 1002 Elm insurance cancelled…"), so the classifier
    // returns a facts array and each fact files on its own. The old
    // single-fact shape silently dropped every fact but one.
    const classified = JSON.parse(await geminiText(geminiKey, model,
      `Today is ${new Date().toISOString().slice(0, 10)}. A sibling in a rental-home business group chat wrote: "${text}" (from ${senderName}).
The houses are: ${addresses.join('; ')}. Houses marked "(past house, sold/inactive)" are no longer owned; only use one when the message explicitly names it, and return its exact address without the parenthetical label.
The current tenants are: ${tenantList || 'none'}.
Split the message into separate concrete facts — one fact per house or topic, at most 6. A message mentioning three houses has three facts. Return ONLY JSON: {"facts":[{"kind":"note|tenant_note|llc_note|expense|mileage|none","property_address":"<exact address from list or null>","tenant_name":"<exact tenant name from list, or first name only if that is all the message gives, or null>","amount":0,"miles":0,"one_way":false,"trip_date":"YYYY-MM-DD or null","confidence":0.0,"title":"<short plain professional title; no profanity, slang, or editorializing>","irs_category":"<one of: Advertising; Auto and travel; Cleaning and maintenance; Commissions; Insurance; Legal and other professional fees; Management fees; Mortgage interest paid to banks; Other interest; Repairs; Supplies; Taxes; Utilities; Depreciation expense or depletion; Other; only for expenses>","note":"<the fact rewritten as a professional, neutral note suitable for a business record; no profanity, slang, or editorializing; keep specifics like dates, amounts, names of parts>"}]}
kind "expense" only if they clearly say they bought/paid for something for a house, with an amount. kind "mileage" if they clearly say they drove/went to a house or on a rental-business trip ("drove to 512 and back", "went by 913 today", "drove 400 miles to Yukon for 512"). Set miles to the stated number, or 0 if none stated (their saved default round-trip miles will be used — never estimate miles yourself). Set one_way true only if they explicitly say one way / only drove there / did not drive back. Set trip_date if they state a date ("yesterday", "on Saturday", "Dec 18"), else null. property_address if a house is named, else null. kind "note" only if it is a concrete fact about a specific house worth keeping (damage, repair, appliance, work done or scheduled, insurance or title status for that house); set tenant_name too if the fact also concerns a named tenant. kind "llc_note" if it is a concrete fact about the business as a whole with no specific house (property taxes paid, LLC insurance, bank or accountant matters) worth keeping. kind "tenant_note" if it is a concrete fact about a tenant/occupant worth keeping (job or household change, death or illness in the family, payment behavior, a complaint they made, move-out or renewal plans, contact change) — never opinions, gossip, or speculation about a tenant. The occupant is usually referenced by house, not by name ("the lady in 512 South 3rd had a death in the family", "512's tenant lost his job"): that is still tenant_note, with property_address set to that house (normalize address variants like "512 South 3rd" to the exact address from the list). Set tenant_name only if the name or description clearly identifies one specific tenant from the list; otherwise leave tenant_name null and let the house identify them. A fact about the building itself (damage, repair, appliance) is "note", not tenant_note, even if a tenant is mentioned. Ordinary chat, questions, and opinions are "none" — return an empty facts array if there is nothing concrete.`, true));
    const facts = parseClassifiedFacts(classified);
    // Who sent it (mapped Telegram id) — stamped as created_by on filed
    // rows so the audit log attributes them to the person, not "Automatic".
    const { data: person } = msg.from?.id
      ? await supabase.from('telegram_people')
          .select('user_id, display_name, default_round_trip_miles')
          .eq('sender_id', msg.from.id).maybeSingle()
      : { data: null };
    const filed: string[] = [];
    const seen = new Set<string>();
    for (const fact of facts) {
      if ((fact?.confidence ?? 0) < 0.85 || !fact?.kind || fact.kind === 'none') continue;
      const propertyId = fact.property_address
        ? (properties ?? []).find((p: any) =>
            p.address_line1.toLowerCase() ===
              stripPastHouseLabel(String(fact.property_address)).toLowerCase())?.id ?? null
        : null;
      // Professional records only: never fall back to the raw chat text,
      // which can be salty. If the classifier gave no clean rewrite, file
      // nothing (the raw message is still in the private message log).
      const cleanNote = String(fact.note ?? '').trim();
      const cleanTitle = String(fact.title ?? '').trim();
      const dedupeKey = `${fact.kind}|${propertyId ?? ''}|${cleanNote || cleanTitle}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      if (fact.kind === 'tenant_note') {
        const content = cleanNote || cleanTitle;
        if (!content) continue;
        // Occupants are usually referenced by house, not name: resolve via
        // the house's active lease. Several tenants + none identified ->
        // lease-level note (tenant_id null) rather than guessing a person;
        // vacant house -> plain house note. See tenant-match.ts.
        const target = resolveTenantNoteTarget(fact.tenant_name, roster, propertyId);
        if (!target) continue;
        const row = target.kind === 'tenant'
          ? { tenant_id: target.entry.tenantId, property_id: target.entry.propertyId, lease_id: target.entry.leaseId }
          : target.kind === 'lease'
            ? { tenant_id: null, property_id: target.propertyId, lease_id: target.leaseId }
            : { tenant_id: null, property_id: target.propertyId, lease_id: null };
        const prefix = target.kind === 'lease' ? 'Tenant note (occupant not identified): ' : '';
        const noteOk = await sink.note(
          {
            ...row,
            content: `${prefix}${content} (via Telegram, ${senderName})`,
            created_by: person?.user_id ?? null,
            created_by_email: null,
          },
          `a tenant note (${target.kind}): "${content}"`,
        );
        if (!noteOk) continue;
        filed.push(`tenant-note-${target.kind}`);
        continue;
      }
      if (propertyId && fact.kind === 'note') {
        const content = cleanNote || cleanTitle;
        if (!content) continue;
        // A house fact that also names a tenant gets linked to both.
        const tenant = matchTenant(fact.tenant_name, roster, propertyId);
        const noteOk = await sink.note(
          {
            property_id: propertyId,
            tenant_id: tenant?.tenantId ?? null,
            lease_id: tenant?.leaseId ?? null,
            content: `${content} (via Telegram, ${senderName})`,
            created_by: person?.user_id ?? null,
            created_by_email: null,
          },
          `a note for ${addressOf(propertyId)}: "${content}"`,
        );
        if (!noteOk) continue;
        filed.push(`note:${addressOf(propertyId)}`);
        continue;
      }
      if (fact.kind === 'llc_note' || (fact.kind === 'note' && !propertyId)) {
        // LLC-wide fact ("Property taxes are paid"): a note with no
        // house/tenant/lease parent is an LLC note, shown on Home and
        // the LLC Notes page (admin/manager only). Below the 0.85
        // confidence bar facts never reach here.
        const content = cleanNote || cleanTitle;
        if (!content) continue;
        const noteOk = await sink.note(
          {
            property_id: null,
            tenant_id: null,
            lease_id: null,
            content: `${content} (via Telegram, ${senderName})`,
            created_by: person?.user_id ?? null,
            created_by_email: null,
          },
          `an LLC-wide note: "${content}"`,
        );
        if (!noteOk) continue;
        filed.push('llc-note');
        continue;
      }
      if (propertyId && fact.kind === 'expense' && fact.amount > 0) {
        // Known person -> log straight to Owed to family.
        let logged = false;
        if (person?.user_id) {
          const filedExpense = await sink.expense(
            {
              date: new Date().toISOString().slice(0, 10),
              amount: fact.amount,
              title: (cleanTitle || cleanNote || `Purchase for ${fact.property_address}`).slice(0, 120),
              description: `${cleanNote || cleanTitle || `Purchase for ${fact.property_address}`} (via Telegram)`,
              property_id: propertyId,
              status: 'approved',
              created_by: person.user_id,
              ...(await categoryIds(supabase, fact.irs_category)),
            },
            `an expense of $${fact.amount} for ${addressOf(propertyId)} under Owed to family`,
          );
          if (!filedExpense.error) logged = true;
          // Fall through to the Inbox card below rather than losing it.
          else console.error('telegram expense insert failed', String(filedExpense.error).slice(0, 200));
        }
        if (logged) {
          filed.push('expense-direct');
          continue;
        }
        await sink.inbox(
          {
            kind: 'telegram_expense',
            title: cleanTitle || `Possible expense — ${fact.property_address}`,
            detail: `${senderName} reported a purchase in Telegram: ${cleanNote || cleanTitle || 'house purchase'} ($${fact.amount}, ${fact.property_address}). Confirm who paid and log it under Owed to family.`,
            property_id: propertyId,
            payload: { amount: fact.amount, sender: senderName, chat_id: chatId, message_id: msg.message_id },
          },
          `an Inbox card for a possible $${fact.amount} expense at ${addressOf(propertyId)}`,
        );
        filed.push('expense-inbox');
        continue;
      }
      if (fact.kind === 'mileage') {
        // Explicit miles win; otherwise the sender's saved default round-trip
        // miles (half if explicitly one-way). No default -> don't file.
        let miles = Number(fact.miles) || 0;
        let usedDefault = false;
        if (miles <= 0 && person?.default_round_trip_miles != null) {
          miles = Number(person.default_round_trip_miles) / (fact.one_way ? 2 : 1);
          usedDefault = true;
        }
        if (miles <= 0) continue;
        const tripDate = /^\d{4}-\d{2}-\d{2}$/.test(String(fact.trip_date ?? ''))
          ? String(fact.trip_date)
          : new Date().toISOString().slice(0, 10);
        const rate = mileageRateForDate(tripDate);
        const amount = Math.round(miles * rate * 100) / 100;
        let logged = false;
        if (person?.user_id) {
          const { data: sub } = await supabase.from('expense_subcategories')
            .select('id').eq('irs_category_id', 2).ilike('name', 'Mileage reimbursement').maybeSingle();
          if (sub?.id) {
            const filedMileage = await sink.expense(
              {
                date: tripDate,
                amount,
                title: (cleanTitle || `Mileage${fact.property_address ? ' — ' + fact.property_address : ''}`).slice(0, 120),
                description: `${cleanNote || cleanTitle || 'Mileage'} (via Telegram${usedDefault ? `, default ${miles} mi` : ''})`,
                property_id: propertyId,
                miles,
                mileage_rate: rate,
                status: 'approved',
                created_by: person.user_id,
                irs_category_id: 2,
                subcategory_id: sub.id,
              },
              `a mileage expense of $${amount.toFixed(2)} (${miles} mi${usedDefault ? ', default miles' : ''}) under Owed to family`,
            );
            if (!filedMileage.error) logged = true;
            else console.error('telegram mileage insert failed', String(filedMileage.error).slice(0, 200));
          }
        }
        if (logged) {
          filed.push('mileage-direct');
          continue;
        }
        await sink.inbox(
          {
            kind: 'telegram_mileage',
            title: cleanTitle || 'Possible mileage entry',
            detail: `${senderName} reported driving ${miles} miles in Telegram (${cleanNote || cleanTitle || 'rental business trip'}), about $${amount.toFixed(2)} at the IRS rate. Confirm who drove and log it under Owed to family.`,
            property_id: propertyId,
            payload: { miles, amount, sender: senderName, chat_id: chatId, message_id: msg.message_id },
          },
          `an Inbox card for ${miles} miles of possible mileage ($${amount.toFixed(2)})`,
        );
        filed.push('mileage-inbox');
        continue;
      }
    }
    if (stagingSink) await reply(stagingSummaryReply(stagingSink.summaries));
    return json({ ok: true, stored: true, filed: filed.length ? filed : 'none', mode });
  } catch (err) {
    // Never make Telegram retry-storm us; the message is already stored.
    console.error('telegram-bot error', String(err).slice(0, 300));
    return json({ ok: true, error: String(err).slice(0, 200) });
  }
});
