// Ask AI: chat over the Dahl Heritage Homes database.
//
// The model (Gemini) never touches the database directly. It calls the
// read-only tools below, which query Supabase with the *caller's* JWT, so
// row-level security decides what each user can see (e.g. view_only users
// cannot read monthly_statements or expenses). present_chart /
// present_documents collect rich results for the chat UI to render.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface Chart {
  type: 'bar' | 'line';
  title: string;
  labels: string[];
  series: { name: string; values: number[] }[];
}

interface DocRef {
  title: string;
  property: string | null;
  storage_path: string;
  created_at: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

const TOOLS = [
  {
    name: 'query_properties',
    description:
      'List rental properties with occupancy-relevant fields. Use for questions about which houses exist, are rented/vacant (combine with leases), size, value.',
    parameters: {
      type: 'OBJECT',
      properties: {
        address_contains: { type: 'STRING', description: 'Filter by part of the address, e.g. "3rd" or "Greenwood"' },
      },
    },
  },
  {
    name: 'query_leases',
    description:
      'List leases with property address, rent, deposit, start/end dates, status, and tenant names. Use for rent amounts, lease expirations, who rents a house, occupancy.',
    parameters: {
      type: 'OBJECT',
      properties: {
        address_contains: { type: 'STRING' },
        status: { type: 'STRING', description: 'active or inactive' },
      },
    },
  },
  {
    name: 'query_monthly_statements',
    description:
      'Monthly financial statements from the management company: rent collected, other income, total income, management fee, expenses, disbursement per property per month. Use for payment history, who paid/did not pay, income/expense/disbursement totals and trends. Managers/admins only.',
    parameters: {
      type: 'OBJECT',
      properties: {
        address_contains: { type: 'STRING' },
        year: { type: 'INTEGER', description: 'e.g. 2026' },
        month: { type: 'INTEGER', description: '1-12' },
      },
    },
  },
  {
    name: 'query_expenses',
    description:
      'Recorded expenses with date, amount, description, category, property, status. Managers/admins only.',
    parameters: {
      type: 'OBJECT',
      properties: {
        address_contains: { type: 'STRING' },
        year: { type: 'INTEGER' },
        search: { type: 'STRING', description: 'Search in description' },
      },
    },
  },
  {
    name: 'query_documents',
    description:
      'Search filed documents (leases, invoices, inspection reports, insurance, deeds...). Returns title, property, date, storage_path. Use present_documents to show them to the user.',
    parameters: {
      type: 'OBJECT',
      properties: {
        address_contains: { type: 'STRING' },
        search: { type: 'STRING', description: 'Search in title/description' },
      },
    },
  },
  {
    name: 'query_notes',
    description: 'Family notes attached to properties, newest first.',
    parameters: {
      type: 'OBJECT',
      properties: {
        address_contains: { type: 'STRING' },
        search: { type: 'STRING' },
      },
    },
  },
  {
    name: 'query_bank_transactions',
    description:
      'Actual bank transactions from Relay (synced nightly). Amount sign: positive = money out, negative = money in (deposits). Use for cash position questions, whether a payment/deposit actually happened, distributions, and reconciling Momentum disbursements against deposits. Managers/admins only.',
    parameters: {
      type: 'OBJECT',
      properties: {
        search: { type: 'STRING', description: 'Search in transaction/merchant name' },
        year: { type: 'INTEGER' },
        month: { type: 'INTEGER', description: '1-12' },
        direction: { type: 'STRING', enum: ['in', 'out', 'all'] },
      },
    },
  },
  {
    name: 'present_chart',
    description:
      'Show the user a chart built from data you already queried. Use whenever a comparison or trend over time would help. Values must come from tool results, never invented.',
    parameters: {
      type: 'OBJECT',
      properties: {
        type: { type: 'STRING', description: 'bar or line' },
        title: { type: 'STRING' },
        labels: { type: 'ARRAY', items: { type: 'STRING' } },
        series: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              values: { type: 'ARRAY', items: { type: 'NUMBER' } },
            },
            required: ['name', 'values'],
          },
        },
      },
      required: ['type', 'title', 'labels', 'series'],
    },
  },
  {
    name: 'present_documents',
    description:
      'Show the user document cards they can open. Pass documents exactly as returned by query_documents.',
    parameters: {
      type: 'OBJECT',
      properties: {
        documents: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              property: { type: 'STRING' },
              storage_path: { type: 'STRING' },
              created_at: { type: 'STRING' },
            },
            required: ['title', 'storage_path'],
          },
        },
      },
      required: ['documents'],
    },
  },
];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
  const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash';
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  if (!GEMINI_API_KEY) return json({ error: 'Missing GEMINI_API_KEY configuration' }, 500);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'Missing Authorization header' }, 401);

  // Caller-scoped client: RLS applies to every tool query.
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: userError,
  } = await db.auth.getUser();
  if (userError || !user) return json({ error: 'Invalid caller token' }, 401);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userRole } = await admin
    .from('user_roles')
    .select('role, is_active')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!userRole?.is_active) return json({ error: 'Inactive user' }, 403);
  const role = userRole.role as string;

  let messages: ChatMessage[];
  try {
    const body = await req.json();
    const rawMessages =
      body.messages ??
      [...(Array.isArray(body.history) ? body.history : []), { role: 'user', text: body.question ?? '' }];
    messages = (rawMessages as ChatMessage[])
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .slice(-12);
    // Gemini rejects histories ending with a model turn or with
    // consecutive same-role turns; merge and trim to end on the user.
    const merged: ChatMessage[] = [];
    for (const m of messages) {
      const last = merged[merged.length - 1];
      if (last && last.role === m.role) last.text += '\n' + m.text;
      else merged.push({ ...m });
    }
    while (merged.length && merged[merged.length - 1].role !== 'user') merged.pop();
    while (merged.length && merged[0].role !== 'user') merged.shift();
    messages = merged;
    if (!messages.length || messages[messages.length - 1].role !== 'user') {
      return json({ error: 'Last message must be from the user' }, 400);
    }
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const charts: Chart[] = [];
  const documents: DocRef[] = [];

  async function propertyIds(addressContains?: string): Promise<string[] | null> {
    if (!addressContains) return null;
    const { data } = await db
      .from('properties')
      .select('id')
      .ilike('address_line1', `%${addressContains}%`);
    return (data ?? []).map((p: { id: string }) => p.id);
  }

  async function runTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    const addr = args.address_contains as string | undefined;
    switch (name) {
      case 'query_properties': {
        let q = db
          .from('properties')
          .select('id, address_line1, city, state, zip, bedrooms, bathrooms, square_footage, year_built, is_active')
          .eq('is_active', true)
          .order('address_line1');
        if (addr) q = q.ilike('address_line1', `%${addr}%`);
        const { data, error } = await q;
        return error ? { error: error.message } : { properties: data };
      }
      case 'query_leases': {
        const ids = await propertyIds(addr);
        let q = db
          .from('leases')
          .select(
            'start_date, end_date, monthly_rent, security_deposit, status, property:properties(address_line1), lease_tenants(tenant:tenants(first_name, last_name))',
          )
          .eq('is_active', true)
          .order('start_date', { ascending: false })
          .limit(60);
        if (ids) q = q.in('property_id', ids);
        if (args.status) q = q.eq('status', args.status as string);
        const { data, error } = await q;
        return error ? { error: error.message } : { leases: data };
      }
      case 'query_monthly_statements': {
        const ids = await propertyIds(addr);
        let q = db
          .from('monthly_statements')
          .select(
            'period_start, rent_collected, other_income, total_income, management_fee, other_expenses, total_expenses, disbursement, property:properties(address_line1)',
          )
          .eq('is_active', true)
          .order('period_start')
          .limit(300);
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
        if (error) return { error: error.message, hint: 'Financial data may require manager/admin role.' };
        // Precompute totals server-side: models sum long row lists unreliably.
        const byProperty = new Map<string, Record<string, number>>();
        const grand: Record<string, number> = {
          rent_collected: 0, other_income: 0, total_income: 0,
          total_expenses: 0, disbursement: 0, months: 0,
        };
        for (const row of data ?? []) {
          const name = (row as any).property?.address_line1 ?? 'Unknown';
          const t = byProperty.get(name) ?? {
            rent_collected: 0, other_income: 0, total_income: 0,
            total_expenses: 0, disbursement: 0, months: 0,
          };
          for (const k of ['rent_collected', 'other_income', 'total_income', 'total_expenses', 'disbursement']) {
            const v = Number((row as any)[k] ?? 0);
            t[k] = Math.round((t[k] + v) * 100) / 100;
            grand[k] = Math.round((grand[k] + v) * 100) / 100;
          }
          t.months += 1;
          grand.months += 1;
          byProperty.set(name, t);
        }
        return {
          statements: data,
          totals_by_property: Object.fromEntries(byProperty),
          grand_totals: grand,
          note: 'Use totals_by_property and grand_totals for any sums or charts. Do not add up statement rows yourself.',
        };
      }
      case 'query_expenses': {
        const ids = await propertyIds(addr);
        let q = db
          .from('expenses')
          .select(
            'date, amount, description, status, property:properties(address_line1), category:irs_expense_categories(name)',
          )
          .eq('is_active', true)
          .order('date', { ascending: false })
          .limit(200);
        if (ids) q = q.in('property_id', ids);
        if (args.year) {
          const y = Number(args.year);
          q = q.gte('date', `${y}-01-01`).lte('date', `${y}-12-31`);
        }
        if (args.search) q = q.ilike('description', `%${args.search}%`);
        const { data, error } = await q;
        return error ? { error: error.message } : { expenses: data };
      }
      case 'query_documents': {
        const ids = await propertyIds(addr);
        let q = db
          .from('documents')
          .select('title, description, storage_path, created_at, property:properties(address_line1)')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(40);
        if (ids) q = q.in('property_id', ids);
        if (args.search) q = q.or(`title.ilike.%${args.search}%,description.ilike.%${args.search}%`);
        const { data, error } = await q;
        if (error) return { error: error.message };
        return {
          documents: (data ?? []).map((d: Record<string, unknown>) => ({
            title: d.title,
            description: d.description,
            storage_path: d.storage_path,
            created_at: d.created_at,
            property: (d.property as { address_line1?: string } | null)?.address_line1 ?? null,
          })),
        };
      }
      case 'query_notes': {
        const ids = await propertyIds(addr);
        let q = db
          .from('notes')
          .select('content, created_at, created_by_email, property:properties(address_line1)')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(40);
        if (ids) q = q.in('property_id', ids);
        if (args.search) q = q.ilike('content', `%${args.search}%`);
        const { data, error } = await q;
        return error ? { error: error.message } : { notes: data };
      }
      case 'query_bank_transactions': {
        let q = db
          .from('bank_transactions')
          .select('date, name, merchant_name, amount, pending, category, account_name')
          .eq('is_active', true)
          .order('date', { ascending: false })
          .limit(300);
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
        if (args.direction === 'in') q = q.lt('amount', 0);
        if (args.direction === 'out') q = q.gt('amount', 0);
        const { data, error } = await q;
        if (error) return { error: error.message, hint: 'Bank data may require manager/admin role.' };
        let moneyIn = 0, moneyOut = 0;
        for (const t of data ?? []) {
          const v = Number(t.amount);
          if (v < 0) moneyIn += -v; else moneyOut += v;
        }
        return {
          transactions: data,
          totals: {
            money_in: Math.round(moneyIn * 100) / 100,
            money_out: Math.round(moneyOut * 100) / 100,
            count: (data ?? []).length,
          },
          note: 'Use totals for sums. Amounts: negative in rows = deposit, positive = payment out. Present deposits as positive dollars to the user.',
        };
      }
      case 'present_chart': {
        charts.push(args as unknown as Chart);
        return { ok: true, shown: 'chart' };
      }
      case 'present_documents': {
        const docs = (args.documents as DocRef[]) ?? [];
        documents.push(...docs);
        return { ok: true, shown: docs.length };
      }
      default:
        return { error: `Unknown tool ${name}` };
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const system = `You are the assistant for Dahl Heritage Homes, a family rental business with about 12 houses in Yukon/Oklahoma City, managed by Momentum Real Estate. Today is ${today}. The user's role is ${role}.

Answer questions using the tools to query the real database. Never invent numbers, dates, tenants, or documents — if the data does not say, say so. Do arithmetic carefully from tool results and show key figures. Money is USD.

Guidance:
- Occupancy: a house is rented if it has an active lease; vacant otherwise. Note 1002 Elm is no longer owned even if listed; exclude it from counts unless asked about it specifically.
- Monthly statements: total_income is what was collected that month (rent + pet/prorated/other); disbursement is what the owners received after expenses. A house "didn't pay" in a month if total_income is 0 or far below its usual rent.
- When a trend or comparison would help, call present_chart with the queried numbers (bar for comparisons, line for time series).
- When the user asks to see/find a document, query_documents then present_documents with the matches.
- Keep answers plain-language and concise, like explaining to family. Use short lists or a small table when it helps. Mention the source briefly (e.g. "from Momentum's December statement").
- You are read-only: you cannot change records, approve expenses, or send messages. If asked, explain that and offer the information needed to do it in the app.`;

  const contents: unknown[] = messages.map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.text }],
  }));

  for (let round = 0; round < 8; round++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          tools: [{ functionDeclarations: TOOLS }],
          generationConfig: { temperature: 0.2 },
        }),
      },
    );
    if (!res.ok) {
      const detail = await res.text();
      return json({ error: `AI provider error (${res.status})`, detail: detail.slice(0, 300) }, 502);
    }
    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts ?? [];
    const calls = parts.filter((p: Record<string, unknown>) => p.functionCall);

    if (!calls.length) {
      const answer = parts
        .map((p: { text?: string }) => p.text ?? '')
        .join('')
        .trim();
      if (!answer && !charts.length && !documents.length && round < 7) {
        contents.push({ role: 'model', parts: [{ text: '(no answer yet)' }] });
        contents.push({
          role: 'user',
          parts: [{ text: 'Please give your final answer now, based on the tool results above.' }],
        });
        continue;
      }
      return json({
        answer:
          answer ||
          (charts.length || documents.length
            ? 'Here is what I found:'
            : 'I looked, but could not come up with an answer to that. Try rephrasing.'),
        charts,
        documents,
      });
    }

    contents.push({ role: 'model', parts });
    const responses = [];
    for (const call of calls) {
      const { name, args } = call.functionCall;
      const result = await runTool(name, args ?? {});
      responses.push({ functionResponse: { name, response: { result } } });
    }
    contents.push({ role: 'user', parts: responses });
  }

  return json({ answer: 'That took too many steps — try asking a narrower question.', charts, documents });
});
