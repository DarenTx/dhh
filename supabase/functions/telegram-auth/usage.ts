// Pure Mini App usage-row builder (unit-tested). One row per successful
// telegram-auth so opens can be reported per person and per host
// (staging vs production). start_param and host are truncated/sanitized:
// both are client-supplied and never free text worth storing whole.
export interface MiniAppOpenRow {
  telegram_user_id: number;
  user_id: string;
  display_name: string;
  start_param: string | null;
  host: string | null;
}

const KNOWN_HOSTS = new Set(['dahlheritagehomes.com', 'staging.dahlheritagehomes.com']);

/** Keep known hosts as-is; keep other plausible hostnames (truncated) so
 *  unexpected serving hosts stay visible; anything else becomes null.
 *  Never throws — logging must not block sign-in. */
export function sanitizeHost(host: unknown): string | null {
  if (typeof host !== 'string') return null;
  const h = host.trim().toLowerCase().slice(0, 64);
  if (!h) return null;
  if (KNOWN_HOSTS.has(h)) return h;
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h) ? h : null;
}

export function miniAppOpenRow(
  telegramUserId: number,
  userId: string,
  displayName: string,
  startParam: string | null,
  host?: unknown,
): MiniAppOpenRow {
  const trimmed = startParam?.trim() ? startParam.trim().slice(0, 64) : null;
  return {
    telegram_user_id: telegramUserId,
    user_id: userId,
    display_name: displayName,
    start_param: trimmed,
    host: sanitizeHost(host),
  };
}
