-- Telegram shadow/staging mode (2026-12-24).
--
-- Chats listed in the TELEGRAM_STAGING_CHAT_IDS Edge Function secret run
-- the bot in dry-run: classification and answers work, but every would-be
-- write (note, expense, mileage, receipt evidence, Inbox card) is recorded
-- here as JSON instead of landing in the real tables/storage. The bot
-- replies in the staging chat with a "[STAGING] Would file: ..." summary.
-- Production chats (TELEGRAM_ALLOWED_CHAT_IDS) are unchanged.
--
-- RLS fails closed: admin/manager may read (for inspecting dry runs);
-- no insert/update/delete policies, so only the service role (the Edge
-- Function) can write. Anon has no privileges (default privileges from
-- the 2026-12-20 lockdown, restated here for this table).

create table if not exists public.telegram_staging_events (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null,
  message_id bigint not null,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists telegram_staging_events_chat_created_idx
  on public.telegram_staging_events (chat_id, created_at desc);

alter table public.telegram_staging_events enable row level security;

revoke all on public.telegram_staging_events from anon, authenticated;
grant select on public.telegram_staging_events to authenticated;
grant all on public.telegram_staging_events to service_role;

drop policy if exists telegram_staging_events_manager_select
  on public.telegram_staging_events;
create policy telegram_staging_events_manager_select
  on public.telegram_staging_events
  for select
  to authenticated
  using (private.has_app_role(array['admin', 'manager']));

comment on table public.telegram_staging_events is
  'Dry-run filing payloads from Telegram staging chats (shadow mode). Never real records.';
