-- Remove approval workflow + dormant Gmail integration (approved 2026-12-20).
-- Honor system replaced approvals on 2026-12-19; Resend capture replaced the
-- Gmail OAuth/Pub/Sub pipeline. Idempotent where practical.

-- 1. Resolve pending items per honor system.
update public.expenses set status = 'approved' where status = 'pending';
update public.guaranteed_payments set status = 'approved' where status = 'pending';

-- 2. Disarm approval triggers.
drop trigger if exists expense_after_insert on public.expenses;
drop trigger if exists guaranteed_payment_after_insert on public.guaranteed_payments;
drop trigger if exists resolve_approval_status on public.approval_requirements;
drop trigger if exists cascade_delete_approvals_on_expense on public.expenses;
drop trigger if exists cascade_delete_approvals_on_gp on public.guaranteed_payments;
drop trigger if exists audit_approval_requirements on public.approval_requirements;
drop trigger if exists audit_app_settings on public.app_settings;

-- 3. Drop approval functions.
drop function if exists private.expense_after_insert();
drop function if exists private.guaranteed_payment_after_insert();
drop function if exists private.resolve_approval_status();
drop function if exists private.delete_approval_requirements_for_approvable();
drop function if exists private.create_approval_snapshot(text, uuid, uuid);
drop function if exists private.expense_needs_approval(numeric, integer, integer);
drop function if exists private.gp_needs_approval(uuid, integer, integer, numeric);

-- 4. Drop approval tables (app_settings only held approval thresholds).
drop table if exists public.approval_requirements;
drop table if exists public.app_settings;

-- 5. Gmail integration: stop the watch-renewal cron, drop tables + token RPCs.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'renew-gmail-watch') then
    perform cron.unschedule('renew-gmail-watch');
  end if;
end $$;
drop table if exists public.gmail_processed_messages;
drop table if exists public.gmail_allow_list;
drop table if exists public.gmail_config;
drop function if exists public.get_gmail_refresh_token();
drop function if exists public.upsert_gmail_refresh_token(text);
drop function if exists private.get_gmail_refresh_token();
drop function if exists private.upsert_gmail_refresh_token(text);
