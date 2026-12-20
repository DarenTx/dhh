-- Telegram group bot (2026-12-19): silent listener memory.
-- Every group message the bot can see is stored here so it can answer
-- "catch me up" and file notes/expenses with context. Raw updates kept.
create table if not exists public.telegram_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null,
  message_id bigint not null,
  sender_id bigint,
  sender_name text,
  text text,
  is_bot boolean not null default false,
  raw jsonb,
  created_at timestamptz not null default now(),
  unique (chat_id, message_id)
);
create index if not exists telegram_messages_chat_created_idx
  on public.telegram_messages (chat_id, created_at desc);
alter table public.telegram_messages enable row level security;
create policy telegram_messages_manager_select on public.telegram_messages for select
  using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','manager'));
