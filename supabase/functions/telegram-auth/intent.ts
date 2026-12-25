// Pure Mini App intent decision for telegram-auth (unit-tested).
//
// Two intent kinds share telegram_mini_app_intents (one row per owner):
//
//  * 'staging' — recorded by telegram-bot when /app is sent in the
//    staging group, because the Telegram client dropped
//    startapp=staging on the inline-button path in the 2026-12-24
//    live test. A live staging intent seen on the production host
//    answers with a redirect to staging instead of a session; on the
//    staging host it is satisfied and simply consumed. Either way it
//    is deleted, so it can never bounce a later production open.
//
//  * 'money-YYYY-MM' — seeded by inbound-email for every owner when a
//    monthly statement announcement (with its "See the numbers"
//    button) is posted to the family group. The button tap is
//    invisible to the bot and the client may drop
//    startapp=money-YYYY-MM the same way, so the owner's first
//    production open inside the window is routed to Money at the
//    statement month by returning that start_param, then consumed.
//    An explicit different deep link wins (intent still consumed);
//    a staging-host open neither routes nor consumes, so testing
//    staging never eats the announcement routing.
//
// Expired or missing intents never redirect, never route, and never
// block sign-in.
export interface MiniAppIntent {
  target: string;
  expires_at: string;
}

export const STAGING_MINI_APP_URL = 'https://staging.dahlheritagehomes.com/tg/';
export const PRODUCTION_HOST = 'dahlheritagehomes.com';
export const STAGING_HOST = 'staging.dahlheritagehomes.com';

const MONEY_TARGET = /^money-\d{4}-(0[1-9]|1[0-2])$/;

export interface IntentDecision {
  /** Delete the intent row. */
  consume: boolean;
  /** Answer with this redirect instead of minting a session. */
  redirect: string | null;
  /** Route the page as if this start_param had arrived. */
  startParam: string | null;
}

const NONE: IntentDecision = { consume: false, redirect: null, startParam: null };

export function intentDecision(
  intent: MiniAppIntent | null | undefined,
  host: string | null,
  startParam: string | null | undefined,
  now: Date = new Date(),
): IntentDecision {
  if (!intent) return NONE;
  const expires = Date.parse(intent.expires_at);
  const live = Number.isFinite(expires) && expires > now.getTime();

  if (intent.target === 'staging') {
    return {
      consume: true,
      redirect: live && host === PRODUCTION_HOST ? STAGING_MINI_APP_URL : null,
      startParam: null,
    };
  }

  if (MONEY_TARGET.test(intent.target)) {
    if (!live) return { consume: true, redirect: null, startParam: null };
    // Only a production open can spend the announcement routing;
    // staging tests and unknown hosts leave it for the real open.
    if (host !== PRODUCTION_HOST) return NONE;
    return {
      consume: true,
      redirect: null,
      startParam: startParam ? null : intent.target,
    };
  }

  // Unknown target: clear the junk row, change nothing.
  return { consume: true, redirect: null, startParam: null };
}
