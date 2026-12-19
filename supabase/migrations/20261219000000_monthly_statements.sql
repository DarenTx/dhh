-- Monthly property statements from the management company.
-- One row per property per month: rent collected, other income (pet rent,
-- prorated rent, fees), expenses, and the disbursement to the owners.
-- Qualitative updates stay in notes; invoices stay in documents/expenses.
CREATE TABLE public.monthly_statements (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id     UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  period_start    DATE NOT NULL,
  rent_collected  NUMERIC(10,2) NOT NULL DEFAULT 0,
  other_income    NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_income    NUMERIC(10,2) NOT NULL DEFAULT 0,
  management_fee  NUMERIC(10,2) NOT NULL DEFAULT 0,
  other_expenses  NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_expenses  NUMERIC(10,2) NOT NULL DEFAULT 0,
  disbursement    NUMERIC(10,2) NOT NULL DEFAULT 0,
  source          TEXT NOT NULL DEFAULT 'Momentum Real Estate',
  source_detail   TEXT,
  line_items      JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_by      UUID REFERENCES auth.users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (property_id, period_start)
);

ALTER TABLE public.monthly_statements ENABLE ROW LEVEL SECURITY;

CREATE INDEX monthly_statements_property_idx ON public.monthly_statements (property_id, period_start DESC);

CREATE TRIGGER set_monthly_statements_updated_at
  BEFORE UPDATE ON public.monthly_statements
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER audit_monthly_statements
  AFTER INSERT OR UPDATE OR DELETE ON public.monthly_statements
  FOR EACH ROW EXECUTE FUNCTION private.audit_trigger_fn();

-- Financials: managers and admins only (matches expenses visibility).
CREATE POLICY "monthly_statements: manager select"
  ON public.monthly_statements FOR SELECT
  USING ((select auth.jwt()) -> 'app_metadata' ->> 'role' IN ('admin', 'manager'));

CREATE POLICY "monthly_statements: manager insert"
  ON public.monthly_statements FOR INSERT
  WITH CHECK ((select auth.jwt()) -> 'app_metadata' ->> 'role' IN ('admin', 'manager'));

CREATE POLICY "monthly_statements: manager update"
  ON public.monthly_statements FOR UPDATE
  USING  ((select auth.jwt()) -> 'app_metadata' ->> 'role' IN ('admin', 'manager'))
  WITH CHECK ((select auth.jwt()) -> 'app_metadata' ->> 'role' IN ('admin', 'manager'));

-- Backfill: 2026 year-to-date from Momentum Real Estate's December 2026
-- statements PDF (emailed 2026-12-11), which contains every month.
INSERT INTO public.monthly_statements
  (property_id, period_start, rent_collected, other_income, total_income,
   management_fee, other_expenses, total_expenses, disbursement, source_detail)
SELECT p.id, v.period_start, v.rent_collected, v.other_income, v.total_income,
       v.management_fee, v.other_expenses, v.total_expenses, v.disbursement,
       'December 2026 statements PDF (Momentum Real Estate, 2026-12-11)'
FROM (VALUES
  ('410 Greenwood Dr', DATE '2026-04-01', 1450.00, 0.00, 1450.00, 87.00, 150.00, 237.00, 1213.00),
  ('410 Greenwood Dr', DATE '2026-05-01', 1450.00, 0.00, 1450.00, 87.00, 0.00, 87.00, 1363.00),
  ('410 Greenwood Dr', DATE '2026-06-01', 1450.00, 0.00, 1450.00, 87.00, 0.00, 87.00, 1363.00),
  ('410 Greenwood Dr', DATE '2026-07-01', 1450.00, 0.00, 1450.00, 87.00, 520.00, 607.00, 843.00),
  ('410 Greenwood Dr', DATE '2026-08-01', 1450.00, 0.00, 1450.00, 87.00, 10.00, 97.00, 1353.00),
  ('410 Greenwood Dr', DATE '2026-09-01', 1450.00, 0.00, 1450.00, 87.00, 120.00, 207.00, 1243.00),
  ('410 Greenwood Dr', DATE '2026-10-01', 1450.00, 0.00, 1450.00, 87.00, 0.00, 87.00, 1363.00),
  ('410 Greenwood Dr', DATE '2026-11-01', 1450.00, 0.00, 1450.00, 87.00, 0.00, 87.00, 1363.00),
  ('410 Greenwood Dr', DATE '2026-12-01', 1450.00, 0.00, 1450.00, 87.00, 10.00, 97.00, 1353.00),
  ('403 Teakwood', DATE '2026-04-01', 1300.00, 0.00, 1300.00, 78.00, 0.00, 78.00, 1222.00),
  ('403 Teakwood', DATE '2026-05-01', 1300.00, 0.00, 1300.00, 78.00, 0.00, 78.00, 1222.00),
  ('403 Teakwood', DATE '2026-06-01', 1300.00, 0.00, 1300.00, 78.00, 0.00, 78.00, 1222.00),
  ('403 Teakwood', DATE '2026-07-01', 1300.00, 0.00, 1300.00, 78.00, 0.00, 78.00, 1222.00),
  ('403 Teakwood', DATE '2026-08-01', 1300.00, 0.00, 1300.00, 78.00, 110.00, 188.00, 1112.00),
  ('403 Teakwood', DATE '2026-09-01', 1300.00, 0.00, 1300.00, 78.00, 0.00, 78.00, 1222.00),
  ('403 Teakwood', DATE '2026-10-01', 1300.00, 0.00, 1300.00, 78.00, 0.00, 78.00, 1222.00),
  ('403 Teakwood', DATE '2026-11-01', 1300.00, 0.00, 1300.00, 78.00, 0.00, 78.00, 1222.00),
  ('403 Teakwood', DATE '2026-12-01', 1300.00, 0.00, 1300.00, 78.00, 315.00, 393.00, 907.00),
  ('501 S 3rd St', DATE '2026-04-01', 1050.00, 0.00, 1050.00, 0.00, 158.00, 158.00, 892.00),
  ('501 S 3rd St', DATE '2026-05-01', 1050.00, 0.00, 1050.00, 0.00, 63.00, 63.00, 987.00),
  ('501 S 3rd St', DATE '2026-06-01', 1050.00, 0.00, 1050.00, 0.00, 63.00, 63.00, 987.00),
  ('501 S 3rd St', DATE '2026-07-01', 1050.00, 0.00, 1050.00, 0.00, 63.00, 63.00, 987.00),
  ('501 S 3rd St', DATE '2026-08-01', 1050.00, 0.00, 1050.00, 0.00, 886.00, 886.00, 164.00),
  ('501 S 3rd St', DATE '2026-09-01', 1050.00, 0.00, 1050.00, 0.00, 413.00, 413.00, 637.00),
  ('501 S 3rd St', DATE '2026-10-01', 1050.00, 0.00, 1050.00, 0.00, 63.00, 63.00, 987.00),
  ('501 S 3rd St', DATE '2026-11-01', 1050.00, 0.00, 1050.00, 0.00, 63.00, 63.00, 987.00),
  ('501 S 3rd St', DATE '2026-12-01', 1050.00, 0.00, 1050.00, 0.00, 163.00, 163.00, 887.00),
  ('503 S 3rd St', DATE '2026-03-01', 434.00, 0.00, 434.00, 26.04, 0.00, 26.04, 407.96),
  ('503 S 3rd St', DATE '2026-04-01', 550.00, 0.00, 550.00, 0.00, 232.00, 232.00, 318.00),
  ('503 S 3rd St', DATE '2026-07-01', 1200.00, 600.00, 1800.00, 0.00, 400.00, 400.00, 1400.00),
  ('503 S 3rd St', DATE '2026-08-01', 0.00, 697.00, 697.00, 41.82, 113.37, 155.19, 541.81),
  ('503 S 3rd St', DATE '2026-09-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('503 S 3rd St', DATE '2026-10-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('503 S 3rd St', DATE '2026-11-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('503 S 3rd St', DATE '2026-12-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('512 S 3rd St', DATE '2026-04-01', 70.00, 1150.00, 1220.00, 73.20, 0.00, 73.20, 1146.80),
  ('512 S 3rd St', DATE '2026-05-01', 70.00, 1150.00, 1220.00, 73.20, 0.00, 73.20, 1146.80),
  ('512 S 3rd St', DATE '2026-06-01', 70.00, 1150.00, 1220.00, 73.20, 0.00, 73.20, 1146.80),
  ('512 S 3rd St', DATE '2026-07-01', 70.00, 1150.00, 1220.00, 73.20, 0.00, 73.20, 1146.80),
  ('512 S 3rd St', DATE '2026-08-01', 70.00, 1150.00, 1220.00, 73.20, 10.00, 83.20, 1136.80),
  ('512 S 3rd St', DATE '2026-09-01', 70.00, 1150.00, 1220.00, 73.20, 300.00, 373.20, 846.80),
  ('512 S 3rd St', DATE '2026-12-01', 0.00, 0.00, 0.00, 0.00, 176.89, 176.89, -176.89),
  ('520 S 3rd St', DATE '2026-04-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('520 S 3rd St', DATE '2026-05-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('520 S 3rd St', DATE '2026-06-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('520 S 3rd St', DATE '2026-07-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('520 S 3rd St', DATE '2026-08-01', 1200.00, 0.00, 1200.00, 72.00, 10.00, 82.00, 1118.00),
  ('520 S 3rd St', DATE '2026-09-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('520 S 3rd St', DATE '2026-10-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('520 S 3rd St', DATE '2026-11-01', 1200.00, 0.00, 1200.00, 72.00, 0.00, 72.00, 1128.00),
  ('520 S 3rd St', DATE '2026-12-01', 1200.00, 0.00, 1200.00, 72.00, 1410.00, 1482.00, -282.00),
  ('524 S 3rd St', DATE '2026-04-01', 1150.00, 35.00, 1185.00, 0.00, 71.10, 71.10, 1113.90),
  ('524 S 3rd St', DATE '2026-05-01', 1150.00, 35.00, 1185.00, 0.00, 71.10, 71.10, 1113.90),
  ('524 S 3rd St', DATE '2026-06-01', 1150.00, 35.00, 1185.00, 0.00, 71.10, 71.10, 1113.90),
  ('524 S 3rd St', DATE '2026-07-01', 1150.00, 35.00, 1185.00, 0.00, 71.10, 71.10, 1113.90),
  ('524 S 3rd St', DATE '2026-08-01', 1150.00, 35.00, 1185.00, 0.00, 81.10, 81.10, 1103.90),
  ('524 S 3rd St', DATE '2026-09-01', 1150.00, 35.00, 1185.00, 0.00, 71.10, 71.10, 1113.90),
  ('524 S 3rd St', DATE '2026-10-01', 1150.00, 35.00, 1185.00, 0.00, 71.10, 71.10, 1113.90),
  ('524 S 3rd St', DATE '2026-11-01', 1150.00, 35.00, 1185.00, 0.00, 71.10, 71.10, 1113.90),
  ('524 S 3rd St', DATE '2026-12-01', 1150.00, 35.00, 1185.00, 0.00, 861.10, 861.10, 323.90),
  ('907 S 2nd', DATE '2026-04-01', 1050.00, 0.00, 1050.00, 63.00, 0.00, 63.00, 987.00),
  ('907 S 2nd', DATE '2026-05-01', 1050.00, 0.00, 1050.00, 63.00, 0.00, 63.00, 987.00),
  ('907 S 2nd', DATE '2026-06-01', 1050.00, 0.00, 1050.00, 63.00, 0.00, 63.00, 987.00),
  ('907 S 2nd', DATE '2026-07-01', 1050.00, 0.00, 1050.00, 63.00, 0.00, 63.00, 987.00),
  ('907 S 2nd', DATE '2026-08-01', 1050.00, 0.00, 1050.00, 63.00, 10.00, 73.00, 977.00),
  ('907 S 2nd', DATE '2026-09-01', 1050.00, 0.00, 1050.00, 63.00, 20.00, 83.00, 967.00),
  ('907 S 2nd', DATE '2026-10-01', 1050.00, 0.00, 1050.00, 63.00, 0.00, 63.00, 987.00),
  ('907 S 2nd', DATE '2026-11-01', 1050.00, 0.00, 1050.00, 63.00, 0.00, 63.00, 987.00),
  ('907 S 2nd', DATE '2026-12-01', 1050.00, 0.00, 1050.00, 63.00, 40.00, 103.00, 947.00),
  ('913 Yukon Ave', DATE '2026-04-01', 950.00, 0.00, 950.00, 57.00, 65.00, 122.00, 828.00),
  ('913 Yukon Ave', DATE '2026-05-01', 950.00, 0.00, 950.00, 57.00, 0.00, 57.00, 893.00),
  ('913 Yukon Ave', DATE '2026-06-01', 950.00, 0.00, 950.00, 57.00, 0.00, 57.00, 893.00),
  ('913 Yukon Ave', DATE '2026-07-01', 950.00, 0.00, 950.00, 57.00, 0.00, 57.00, 893.00),
  ('913 Yukon Ave', DATE '2026-08-01', 950.00, 0.00, 950.00, 57.00, 10.00, 67.00, 883.00),
  ('913 Yukon Ave', DATE '2026-09-01', 950.00, 0.00, 950.00, 57.00, 0.00, 57.00, 893.00),
  ('913 Yukon Ave', DATE '2026-10-01', 950.00, 0.00, 950.00, 57.00, 0.00, 57.00, 893.00),
  ('913 Yukon Ave', DATE '2026-11-01', 950.00, 0.00, 950.00, 57.00, 0.00, 57.00, 893.00),
  ('913 Yukon Ave', DATE '2026-12-01', 950.00, 0.00, 950.00, 57.00, 0.00, 57.00, 893.00),
  ('917 Yukon Ave', DATE '2026-04-01', 900.00, 35.00, 935.00, 56.10, 0.00, 56.10, 878.90),
  ('917 Yukon Ave', DATE '2026-05-01', 900.00, 35.00, 935.00, 56.10, 0.00, 56.10, 878.90),
  ('917 Yukon Ave', DATE '2026-06-01', 900.00, 35.00, 935.00, 56.10, 0.00, 56.10, 878.90),
  ('917 Yukon Ave', DATE '2026-07-01', 900.00, 35.00, 935.00, 56.10, 0.00, 56.10, 878.90),
  ('917 Yukon Ave', DATE '2026-08-01', 900.00, 35.00, 935.00, 56.10, 10.00, 66.10, 868.90),
  ('917 Yukon Ave', DATE '2026-09-01', 900.00, 35.00, 935.00, 56.10, 180.00, 236.10, 698.90),
  ('917 Yukon Ave', DATE '2026-10-01', 900.00, 35.00, 935.00, 56.10, 0.00, 56.10, 878.90),
  ('917 Yukon Ave', DATE '2026-11-01', 900.00, 35.00, 935.00, 56.10, 0.00, 56.10, 878.90),
  ('917 Yukon Ave', DATE '2026-12-01', 900.00, 35.00, 935.00, 56.10, 10.00, 66.10, 868.90),
  ('1818 Ronald St', DATE '2026-04-01', 1450.00, 0.00, 1450.00, 0.00, 87.00, 87.00, 1363.00),
  ('1818 Ronald St', DATE '2026-05-01', 1450.00, 0.00, 1450.00, 0.00, 87.00, 87.00, 1363.00),
  ('1818 Ronald St', DATE '2026-06-01', 1450.00, 0.00, 1450.00, 0.00, 87.00, 87.00, 1363.00),
  ('1818 Ronald St', DATE '2026-08-01', 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 223.11),
  ('1818 Ronald St', DATE '2026-09-01', 0.00, 0.00, 0.00, 0.00, 217.49, 217.49, -217.49),
  ('1818 Ronald St', DATE '2026-10-01', 0.00, 0.00, 0.00, 0.00, 97.45, 97.45, -97.45),
  ('1818 Ronald St', DATE '2026-11-01', 0.00, 1900.00, 1900.00, 0.00, 400.00, 400.00, 1500.00),
  ('1818 Ronald St', DATE '2026-12-01', 0.00, 584.00, 584.00, 0.00, 35.04, 35.04, 548.96),
  ('12505 S Park', DATE '2026-04-01', 1400.00, 35.00, 1435.00, 86.10, 380.00, 466.10, 968.90),
  ('12505 S Park', DATE '2026-05-01', 1400.00, 35.00, 1435.00, 86.10, 0.00, 86.10, 1348.90),
  ('12505 S Park', DATE '2026-06-01', 1400.00, 35.00, 1435.00, 86.10, 0.00, 86.10, 1348.90),
  ('12505 S Park', DATE '2026-07-01', 1400.00, 35.00, 1435.00, 86.10, 0.00, 86.10, 1348.90),
  ('12505 S Park', DATE '2026-08-01', 1400.00, 35.00, 1435.00, 86.10, 10.00, 96.10, 1338.90),
  ('12505 S Park', DATE '2026-09-01', 1400.00, 35.00, 1435.00, 86.10, 0.00, 86.10, 1348.90),
  ('12505 S Park', DATE '2026-10-01', 1400.00, 35.00, 1435.00, 86.10, 0.00, 86.10, 1348.90),
  ('12505 S Park', DATE '2026-11-01', 1400.00, 35.00, 1435.00, 86.10, 0.00, 86.10, 1348.90),
  ('12505 S Park', DATE '2026-12-01', 1400.00, 35.00, 1435.00, 86.10, 30.00, 116.10, 1318.90)
) AS v(address_line1, period_start, rent_collected, other_income, total_income,
       management_fee, other_expenses, total_expenses, disbursement)
JOIN public.properties p ON p.address_line1 = v.address_line1
ON CONFLICT (property_id, period_start) DO UPDATE SET
  rent_collected = EXCLUDED.rent_collected,
  other_income   = EXCLUDED.other_income,
  total_income   = EXCLUDED.total_income,
  management_fee = EXCLUDED.management_fee,
  other_expenses = EXCLUDED.other_expenses,
  total_expenses = EXCLUDED.total_expenses,
  disbursement   = EXCLUDED.disbursement,
  source_detail  = EXCLUDED.source_detail;
