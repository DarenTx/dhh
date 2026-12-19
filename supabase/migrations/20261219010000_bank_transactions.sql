-- Relay bank transactions synced nightly via Plaid (applied 2026-12-19).
create table if not exists public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  plaid_transaction_id text unique not null,
  account_id text, account_name text, account_mask text,
  date date not null, authorized_date date,
  name text, merchant_name text,
  amount numeric(12,2) not null, -- Plaid sign: positive = out, negative = in
  pending boolean default false, category text,
  property_id uuid references public.properties(id),
  source text default 'Relay via Plaid',
  raw jsonb, is_active boolean default true,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
alter table public.bank_transactions enable row level security;
create policy "bank_transactions: manager select" on public.bank_transactions for select
  using (((auth.jwt() -> 'app_metadata') ->> 'role') = any (array['admin','manager']));
create index if not exists bank_transactions_date_idx on public.bank_transactions(date desc);
