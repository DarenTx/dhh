// Telegram Mini App auth (Phase 1). verify_jwt=false: the caller has no
// Supabase JWT yet; this function does its own authentication by verifying
// Telegram's signed initData (HMAC, bot token never leaves the server),
// then mints a normal Supabase session for the mapped EXISTING auth user
// so every RLS policy and role rule applies unchanged. Unknown or
// inactive Telegram ids are refused; failures do not distinguish causes
// beyond a friendly not-an-owner response. Fail-closed throughout.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { verifyInitData } from './initdata.ts';
import { miniAppOpenRow, sanitizeHost } from './usage.ts';
import { intentDecision } from './intent.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

// Best-effort in-memory rate limit (per isolate): 10 attempts / 5 min / key.
const attempts = new Map<string, number[]>();
function rateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((t) => now - t < 300_000);
  recent.push(now);
  attempts.set(key, recent);
  return recent.length > 10;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!botToken || !supabaseUrl || !serviceKey) return json(500, { error: 'not_configured' });

  let initData = '';
  let host: unknown = null;
  try {
    const body = await req.json();
    initData = String(body?.initData ?? '');
    host = body?.host ?? null;
  } catch {
    /* fall through */
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (rateLimited(ip)) return json(429, { error: 'too_many_attempts' });

  const verified = await verifyInitData(initData, botToken, Math.floor(Date.now() / 1000));
  if (!verified) return json(401, { error: 'invalid_launch_data' });
  if (rateLimited(`tg:${verified.telegramUserId}`))
    return json(429, { error: 'too_many_attempts' });

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const { data: identity, error: idError } = await admin
    .from('telegram_identities')
    .select('user_id, display_name, is_active')
    .eq('telegram_user_id', verified.telegramUserId)
    .maybeSingle();
  if (idError || !identity || !identity.is_active) {
    return json(403, {
      error: 'not_an_owner',
      message: 'This app is for the Dahl Heritage Homes owners.',
    });
  }
  const { data: roleRow } = await admin
    .from('user_roles')
    .select('role, is_active')
    .eq('user_id', identity.user_id)
    .maybeSingle();
  if (!roleRow?.is_active)
    return json(403, {
      error: 'not_an_owner',
      message: 'This app is for the Dahl Heritage Homes owners.',
    });

  // Intent fallback for dropped startapp parameters (client dropped
  // startapp=staging in the 2026-12-24 live test): a live staging
  // intent seen on production answers with a redirect to staging (no
  // session, no open logged); a live statement 'money-YYYY-MM' intent
  // routes this first production open to Money at the statement month
  // by supplying the start_param the client may have dropped.
  // Best-effort — intent errors never block sign-in.
  let intentStartParam: string | null = null;
  try {
    const { data: intent } = await admin
      .from('telegram_mini_app_intents')
      .select('target, expires_at')
      .eq('telegram_user_id', verified.telegramUserId)
      .maybeSingle();
    const decision = intentDecision(intent, sanitizeHost(host), verified.startParam);
    if (decision.consume) {
      await admin
        .from('telegram_mini_app_intents')
        .delete()
        .eq('telegram_user_id', verified.telegramUserId);
    }
    if (decision.redirect) return json(200, { redirect: decision.redirect });
    intentStartParam = decision.startParam;
  } catch (e) {
    console.error('mini app intent check failed', e);
  }
  // Effective landing route: the client's own start_param wins; the
  // statement intent only fills in when the client dropped it.
  const effectiveStartParam = verified.startParam || intentStartParam;

  const { data: userData, error: userError } = await admin.auth.admin.getUserById(identity.user_id);
  const email = userData?.user?.email;
  if (userError || !email) return json(500, { error: 'session_failed' });

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || !tokenHash) return json(500, { error: 'session_failed' });

  const anon = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    auth: { persistSession: false },
  });
  const { data: session, error: otpError } = await anon.auth.verifyOtp({
    type: 'magiclink',
    token_hash: tokenHash,
  });
  if (otpError || !session.session) return json(500, { error: 'session_failed' });

  // Usage log: one row per successful open, best-effort. A logging
  // failure must never change the auth outcome.
  const { error: usageError } = await admin
    .from('telegram_mini_app_opens')
    .insert(
      miniAppOpenRow(
        verified.telegramUserId,
        identity.user_id,
        identity.display_name,
        effectiveStartParam,
        host,
      ),
    );
  if (usageError) console.error('mini app usage log failed', usageError.message);

  return json(200, {
    access_token: session.session.access_token,
    refresh_token: session.session.refresh_token,
    expires_at: session.session.expires_at,
    display_name: identity.display_name,
    role: roleRow.role,
    start_param: effectiveStartParam,
  });
});
