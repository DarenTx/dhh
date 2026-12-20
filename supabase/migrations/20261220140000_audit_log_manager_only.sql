-- Audit log contains full old/new jsonb for every table, including the
-- expense/guaranteed-payment data the manager guard exists to hide.
-- Restrict reads to admin/manager to match the route guard (2026-12-20
-- code-quality review, fix-soon #3). Previously any authenticated user
-- (including view_only) could read it.
DROP POLICY IF EXISTS "audit_log: authenticated select" ON public.audit_log;
DROP POLICY IF EXISTS "audit_log: admin and manager select" ON public.audit_log;

CREATE POLICY "audit_log: admin and manager select"
  ON public.audit_log
  FOR SELECT
  USING ((select auth.jwt()) -> 'app_metadata' ->> 'role' IN ('admin', 'manager'));
