-- Relay/Plaid bank transactions, written by nightly sync (applied 2026-12-19;
-- migration file backfilled 2026-12-20 to match live schema — table already
-- exists in production, so every statement is idempotent).
create table if not exists public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  plaid_transaction_id text not null unique,
  account_id text,
  account_name text,
  account_mask text,
  date date not null,
  authorized_date date,
  name text,
  merchant_name text,
  amount numeric(12,2) not null,
  pending boolean default false,
  category text,
  property_id uuid references public.properties(id),
  source text default 'Relay via Plaid',
  raw jsonb,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists bank_transactions_date_idx
  on public.bank_transactions (date desc);
alter table public.bank_transactions enable row level security;
drop policy if exists "bank_transactions: manager select" on public.bank_transactions;
create policy "bank_transactions: manager select" on public.bank_transactions for select
  using (((auth.jwt() -> 'app_metadata') ->> 'role') = any (array['admin','manager']));
