// Auth user alert webhook, called by a Postgres trigger via pg_net when a
// new auth user is created or a non-allowlisted user signs in.
// verify_jwt=false (config.toml); authenticated by AUTH_ALERT_SECRET header.
// Invited users are skipped: the invite flow assigns their role right after
// creation, and public sign-up is disabled in Auth config.
Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const secret = Deno.env.get('AUTH_ALERT_SECRET');
  if (!secret || req.headers.get('x-alert-secret') !== secret) {
    return json({ error: 'unauthorized' }, 401);
  }

  let payload: {
    event?: string;
    email?: string;
    provider?: string;
    invited_at?: string | null;
  };
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }

  if (payload.event === 'created' && payload.invited_at) {
    return json({ ok: true, skipped: 'invited user' });
  }

  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const chatId = (Deno.env.get('TELEGRAM_ALLOWED_CHAT_IDS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)[0];
  if (!token || !chatId) return json({ error: 'telegram not configured' }, 500);

  const email = payload.email ?? '(no email)';
  const provider = payload.provider ? ` via ${payload.provider}` : '';
  const text =
    payload.event === 'created'
      ? `⚠️ New Dahl Heritage Homes account created: ${email}${provider}. Public sign-up is disabled and they have no role/access unless an admin invites or assigns one.`
      : `⚠️ Sign-in by a Dahl Heritage Homes account with no active role: ${email}${provider}. They have no data access.`;

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  if (!res.ok) return json({ error: 'telegram send failed' }, 502);
  return json({ ok: true });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
