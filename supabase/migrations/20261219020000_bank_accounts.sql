-- Relay account balances snapshot, updated by nightly sync (applied 2026-12-19).
create table if not exists public.bank_accounts (
  account_id text primary key, name text, mask text, subtype text,
  available numeric(12,2), current numeric(12,2),
  updated_at timestamptz default now()
);
alter table public.bank_accounts enable row level security;
create policy "bank_accounts: manager select" on public.bank_accounts for select
  using (((auth.jwt() -> 'app_metadata') ->> 'role') = any (array['admin','manager']));
