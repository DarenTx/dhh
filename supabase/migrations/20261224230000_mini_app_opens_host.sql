-- Host tracking for Telegram Mini App opens (2026-12-24).
--
-- telegram_mini_app_opens recorded who/when but not which host served
-- the page, so a production open could not be told from a staging one.
-- The Mini App now sends location.hostname through telegram-auth, which
-- sanitizes it server-side (known hosts kept, plausible hostnames kept
-- truncated, junk -> null) and stores it here. Existing rows stay null
-- (host unknown). Additive only; RLS/grants unchanged.
alter table public.telegram_mini_app_opens
  add column if not exists host text;

comment on column public.telegram_mini_app_opens.host is
  'Hostname that served the Mini App (e.g. dahlheritagehomes.com vs staging.dahlheritagehomes.com); null for opens before host tracking.';
