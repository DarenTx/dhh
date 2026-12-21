-- Mileage expenses: a mileage entry is a normal expense (Auto and travel /
-- Mileage reimbursement) with miles + the IRS rate snapshotted per row.
-- amount = round(miles * mileage_rate, 2), computed app-side because
-- amount is shared with ordinary expenses. Both columns null = ordinary
-- expense; both set = mileage log entry (no receipt required).
-- Rates live in src/app/core/config.ts (MILEAGE_RATES, date-ranged).

alter table public.expenses
  add column if not exists miles numeric(10,2);

alter table public.expenses
  add column if not exists mileage_rate numeric(6,4);

alter table public.expenses
  add constraint expenses_mileage_pair_check
  check (
    (miles is null and mileage_rate is null)
    or (miles is not null and mileage_rate is not null and miles > 0 and mileage_rate > 0)
  );
