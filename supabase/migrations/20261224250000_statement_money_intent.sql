-- Statement "See the numbers" intent (2026-12-24).
--
-- The monthly statement announcement now carries an inline button
-- deep-linking to the Mini App Money tab
-- (t.me/Dahl_Heritage_Homes_Bot/app?startapp=money-YYYY-MM). The
-- Telegram client dropped startapp on the inline-button path in the
-- 2026-12-24 live test, and a URL-button tap is invisible to the bot,
-- so inbound-email also seeds a per-owner intent
-- (target 'money-YYYY-MM', 72h) when the announcement is sent.
-- telegram-auth routes that owner's first production open in the
-- window to Money at the statement month and consumes the intent;
-- staging-host opens neither route nor consume. This widens the
-- target check from staging-only to staging or money-YYYY-MM.
alter table public.telegram_mini_app_intents
  drop constraint if exists telegram_mini_app_intents_target_check;

alter table public.telegram_mini_app_intents
  add constraint telegram_mini_app_intents_target_check
  check (target = 'staging' or target ~ '^money-[0-9]{4}-(0[1-9]|1[0-2])$');

comment on table public.telegram_mini_app_intents is
  'Short-lived Mini App intents: staging redirect from /app, statement money routing from the announcement. Service-role only.';
