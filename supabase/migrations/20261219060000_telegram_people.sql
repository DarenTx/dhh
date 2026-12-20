-- Map Telegram sender ids to app users so group-chat expenses from known
-- people log straight to Owed to family; unknown senders queue in Inbox.
create table if not exists public.telegram_people (
  sender_id bigint primary key,
  user_id uuid not null,
  display_name text,
  created_at timestamptz default now()
);
alter table public.telegram_people enable row level security;
