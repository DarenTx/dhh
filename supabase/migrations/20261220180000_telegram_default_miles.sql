-- Per-person default round-trip mileage for Telegram mileage filing.
-- No home addresses stored — just a number each sibling can have changed.
-- Daren (Fort Worth, ~205 mi each way): 410 placeholder.
-- Dedra (Round Rock, ~330 mi each way): 660 placeholder.
-- Kindra (Yukon, near the houses): no default; she states miles explicitly.

alter table public.telegram_people
  add column if not exists default_round_trip_miles numeric(10,2);

update public.telegram_people set default_round_trip_miles = 410
  where display_name ilike 'Daren%';
update public.telegram_people set default_round_trip_miles = 660
  where display_name ilike 'Dedra%';
