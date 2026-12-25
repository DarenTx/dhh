// Pure staging-intent decision for telegram-auth (unit-tested).
//
// The Telegram client dropped startapp=staging on the inline-button
// path in the 2026-12-24 live test, so the bot records a short-lived
// intent when /app is sent in the staging group. If that intent is
// live when the Mini App authenticates from the production host, auth
// answers with a redirect to staging instead of a session. On the
// staging host the intent is satisfied and just consumed. Expired or
// missing intents never redirect and never block sign-in.
export interface MiniAppIntent {
  target: string;
  expires_at: string;
}

export const STAGING_MINI_APP_URL = 'https://staging.dahlheritagehomes.com/tg/';
export const PRODUCTION_HOST = 'dahlheritagehomes.com';

/** Redirect URL when a live staging intent lands on production, else null. */
export function intentRedirect(
  intent: MiniAppIntent | null | undefined,
  host: string | null,
  now: Date = new Date(),
): string | null {
  if (!intent || intent.target !== 'staging') return null;
  if (host !== PRODUCTION_HOST) return null;
  const expires = Date.parse(intent.expires_at);
  if (!Number.isFinite(expires) || expires <= now.getTime()) return null;
  return STAGING_MINI_APP_URL;
}

/** Any live-or-dead intent row should be cleared once auth sees it, so a
 *  staging /app can never bounce a later intentional production open. */
export function intentShouldConsume(intent: MiniAppIntent | null | undefined): boolean {
  return Boolean(intent);
}
