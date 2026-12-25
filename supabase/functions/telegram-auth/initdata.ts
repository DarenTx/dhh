// Pure Telegram Mini App initData verification (unit-tested).
// Algorithm: secret = HMAC-SHA256(key="WebAppData", msg=bot token);
// hash = HMAC-SHA256(key=secret, msg=sorted "key=value" lines, hash excluded).
export interface VerifiedInitData {
  telegramUserId: number;
  firstName: string;
  authDate: number;
  startParam: string | null;
}

async function hmac(key: ArrayBuffer | Uint8Array, msg: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(msg));
}

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Returns the verified payload, or null for any failure (bad signature,
 * stale/future auth_date, malformed). Callers must not distinguish causes. */
export async function verifyInitData(
  initData: string,
  botToken: string,
  nowSeconds: number,
  maxAgeSeconds = 3600,
): Promise<VerifiedInitData | null> {
  try {
    if (!initData || !botToken) return null;
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;
    const lines: string[] = [];
    for (const [k, v] of params.entries()) if (k !== 'hash') lines.push(`${k}=${v}`);
    lines.sort();
    const secret = await hmac(new TextEncoder().encode('WebAppData'), botToken);
    const expected = toHex(await hmac(secret, lines.join('\n')));
    if (!timingSafeEqual(expected, hash.toLowerCase())) return null;
    const authDate = Number(params.get('auth_date'));
    if (
      !Number.isFinite(authDate) ||
      nowSeconds - authDate > maxAgeSeconds ||
      authDate - nowSeconds > 300
    )
      return null;
    const user = JSON.parse(params.get('user') ?? '{}') as { id?: unknown; first_name?: unknown };
    if (typeof user.id !== 'number') return null;
    return {
      telegramUserId: user.id,
      firstName: typeof user.first_name === 'string' ? user.first_name : '',
      authDate,
      startParam: params.get('start_param'),
    };
  } catch {
    return null;
  }
}
