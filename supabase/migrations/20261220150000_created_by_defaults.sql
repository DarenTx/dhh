-- created_by/uploaded_by were empty on most tables because only expenses,
-- guaranteed_payments, and inspections defaulted them to auth.uid(); the
-- rest relied on inserting code remembering to set them (2026-12-20
-- unused-columns audit, approved by Daren). Add the same default everywhere.
-- Service-role/script inserts still get null (= automated). No backfill:
-- existing rows' authors are unknown and guessing would corrupt the record.

alter table public.expense_subcategories alter column created_by set default auth.uid();
alter table public.leases alter column created_by set default auth.uid();
alter table public.monthly_statements alter column created_by set default auth.uid();
alter table public.notes alter column created_by set default auth.uid();
alter table public.properties alter column created_by set default auth.uid();
alter table public.property_market_values alter column created_by set default auth.uid();
alter table public.tenants alter column created_by set default auth.uid();
alter table public.ai_extraction_drafts alter column created_by set default auth.uid();

alter table public.documents alter column uploaded_by set default auth.uid();
alter table public.expense_evidence alter column uploaded_by set default auth.uid();
alter table public.inspection_photos alter column uploaded_by set default auth.uid();
