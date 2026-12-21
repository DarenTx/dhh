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
