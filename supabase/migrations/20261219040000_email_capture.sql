-- Email capture pipeline (applied 2026-12-19): raw inbound mail + review queue.
create table if not exists public.inbound_emails (
  id uuid primary key default gen_random_uuid(),
  message_id text unique, sender text, subject text, body_text text,
  raw jsonb, status text not null default 'received', error_detail text,
  created_at timestamptz not null default now(), processed_at timestamptz
);
create table if not exists public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null, title text not null, detail text,
  property_id uuid references public.properties(id), payload jsonb,
  status text not null default 'open',
  source_email_id uuid references public.inbound_emails(id),
  created_at timestamptz not null default now(), resolved_at timestamptz
);
alter table public.inbound_emails enable row level security;
alter table public.inbox_items enable row level security;
create policy inbox_items_manager_select on public.inbox_items for select
  using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','manager'));
create policy inbox_items_manager_update on public.inbox_items for update
  using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin','manager'));
