-- Honor system: no approvals; track reimbursement instead (applied 2026-12-19).
alter table public.expenses add column if not exists reimbursed_at date;
alter table public.expenses add column if not exists reimbursed_via text;
alter table public.expenses add column if not exists bank_transaction_id uuid references public.bank_transactions(id);
alter table public.guaranteed_payments add column if not exists reimbursed_at date;
alter table public.guaranteed_payments add column if not exists reimbursed_via text;
alter table public.guaranteed_payments add column if not exists bank_transaction_id uuid references public.bank_transactions(id);
