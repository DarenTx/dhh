-- Guaranteed payments: snapshot the hourly rate per entry and derive the
-- dollar amount in the database, so historical entries keep their amount
-- even if the configured rate (src/app/core/config.ts) changes later.
-- Existing rows backfill at $50/hour (6.00 hrs -> $300.00).
-- hourly_rate defaults to 50 so older app versions inserting without it
-- still work; amount is generated, never written directly.

alter table public.guaranteed_payments
  add column if not exists hourly_rate numeric(10,2) not null default 50;

alter table public.guaranteed_payments
  add column if not exists amount numeric(12,2)
  generated always as (round(hours_billed * hourly_rate, 2)) stored;
