-- Telegram Mini App staging intent (2026-12-24).
--
-- Live test 2026-12-24 22:02 CST: /app in DHH Staging produced a button
-- with the correct https://t.me/Dahl_Heritage_Homes_Bot/app?startapp=staging
-- URL (verified in telegram_messages.raw), but the Mini App opened on
-- production with start_param null — the Telegram client dropped the
-- startapp parameter on the inline-button path, so the page redirect
-- never fired. The page now also reads tgWebAppStartParam from the URL
-- hash, but this table is the belt-and-suspenders fallback that does not
-- depend on the client passing the parameter at all:
--
--   * telegram-bot: /app in the staging group records a short-lived
--     'staging' intent for the sender; /app anywhere else clears it
--     (latest /app wins).
--   * telegram-auth: after verifying initData, a live staging intent
--     seen on the production host returns a redirect to staging instead
--     of minting a session (no open logged); seen on the staging host
--     it is simply consumed. Either way the intent is deleted.
--
-- RLS fails closed: no policies, anon/authenticated revoked; only the
-- service role (Edge Functions) can read or write.
create table if not exists public.telegram_mini_app_intents (
  telegram_user_id bigint primary key,
  target text not null check (target in ('staging')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.telegram_mini_app_intents enable row level security;

revoke all on public.telegram_mini_app_intents from anon, authenticated;
grant all on public.telegram_mini_app_intents to service_role;

comment on table public.telegram_mini_app_intents is
  'Short-lived Mini App environment intent from /app (staging group). Service-role only.';
