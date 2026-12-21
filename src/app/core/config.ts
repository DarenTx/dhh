/**
 * App-wide configuration constants.
 *
 * HOURLY_RATE_USD is the guaranteed-payments (family hours) rate.
 * To change the rate, edit this one value and redeploy. Existing entries
 * keep the rate they were logged at (stored per row as hourly_rate), so
 * changing this only affects new entries.
 */
export const HOURLY_RATE_USD = 50;

/** Dollar amount for a guaranteed-payment entry, rounded to cents. */
export function guaranteedPaymentAmount(hours: number, rate: number = HOURLY_RATE_USD): number {
  if (!Number.isFinite(hours) || hours <= 0) return 0;
  return Math.round(hours * rate * 100) / 100;
}

/**
 * IRS standard mileage rates (business use), dollars per mile, date-ranged
 * because the IRS sometimes raises the rate mid-year (2026: 72.5¢ Jan–Jun,
 * 76¢ Jul–Dec). The IRS usually announces the next year's rate in December —
 * add a new { from, rate } entry then and redeploy. Entries keep the rate
 * they were logged at (stored per row as expenses.mileage_rate), so adding
 * a rate only affects new entries. Dates after the last entry use that
 * latest rate until the table is updated.
 */
export const MILEAGE_RATES: ReadonlyArray<{ from: string; rate: number }> = [
  { from: '2026-01-01', rate: 0.725 },
  { from: '2026-07-01', rate: 0.76 },
];

/** IRS mileage rate in effect on an ISO date (YYYY-MM-DD). */
export function mileageRateForDate(date: string): number {
  let rate = MILEAGE_RATES[0].rate;
  for (const entry of MILEAGE_RATES) {
    if (date >= entry.from) rate = entry.rate;
  }
  return rate;
}

/** Dollar amount for a mileage entry, rounded to cents. */
export function mileageAmount(miles: number, rate: number): number {
  if (!Number.isFinite(miles) || miles <= 0 || !Number.isFinite(rate) || rate <= 0) return 0;
  return Math.round(miles * rate * 100) / 100;
}

/** Human label for a per-mile rate, e.g. 0.76 -> "76¢/mile", 0.725 -> "72.5¢/mile". */
export function mileageRateLabel(rate: number): string {
  const cents = Math.round(rate * 1000) / 10;
  return `${Number.isInteger(cents) ? cents.toFixed(0) : cents.toFixed(1)}¢/mile`;
}
