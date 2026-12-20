-- Allow county assessor as a market value source (tax assessment values
-- alongside Zillow estimates and appraisals).
alter table public.property_market_values
  drop constraint if exists property_market_values_source_check;

alter table public.property_market_values
  add constraint property_market_values_source_check
  check (source in ('zillow', 'appraisal', 'county_assessor', 'manual', 'other'));
