import { describe, expect, it } from 'vitest';
import { verifyInitData } from './initdata';

const TOKEN = '123456:test-bot-token';
async function sign(fields: Record<string, string>, token = TOKEN): Promise<string> {
  const lines = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort();
  const enc = new TextEncoder();
  const k1 = await crypto.subtle.importKey(
    'raw',
    enc.encode('WebAppData'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const secret = await crypto.subtle.sign('HMAC', k1, enc.encode(token));
  const k2 = await crypto.subtle.importKey(
    'raw',
    secret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', k2, enc.encode(lines.join('\n')));
  const hash = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return new URLSearchParams({ ...fields, hash }).toString();
}
const NOW = 1_800_000_000;
const base = () => ({
  auth_date: String(NOW - 60),
  query_id: 'AAE',
  user: JSON.stringify({ id: 7379766709, first_name: 'Daren' }),
});

describe('verifyInitData', () => {
  it('accepts a correctly signed payload and extracts the user', async () => {
    const v = await verifyInitData(
      await sign({ ...base(), start_param: 'money-2026-12' }),
      TOKEN,
      NOW,
    );
    expect(v?.telegramUserId).toBe(7379766709);
    expect(v?.startParam).toBe('money-2026-12');
  });
  it('rejects a tampered user id (unknown-id impersonation)', async () => {
    const good = await sign(base());
    const tampered = good.replace('7379766709', '9999999999');
    expect(await verifyInitData(tampered, TOKEN, NOW)).toBeNull();
  });
  it('rejects a signature from a different bot token', async () => {
    expect(await verifyInitData(await sign(base(), '999:other'), TOKEN, NOW)).toBeNull();
  });
  it('rejects stale auth_date (replay)', async () => {
    const stale = await sign({ ...base(), auth_date: String(NOW - 7200) });
    expect(await verifyInitData(stale, TOKEN, NOW)).toBeNull();
  });
  it('rejects missing hash / garbage', async () => {
    expect(await verifyInitData('user=%7B%7D', TOKEN, NOW)).toBeNull();
    expect(await verifyInitData('', TOKEN, NOW)).toBeNull();
  });
});
