import { describe, expect, it } from 'vitest';
import { HOURLY_RATE_USD, guaranteedPaymentAmount } from './config';

describe('guaranteedPaymentAmount', () => {
  it('uses the configured $50/hour rate by default', () => {
    expect(HOURLY_RATE_USD).toBe(50);
    expect(guaranteedPaymentAmount(6)).toBe(300);
    expect(guaranteedPaymentAmount(2.5)).toBe(125);
    expect(guaranteedPaymentAmount(0.25)).toBe(12.5);
  });

  it('honors a snapshotted per-entry rate', () => {
    expect(guaranteedPaymentAmount(6, 40)).toBe(240);
  });

  it('rounds to cents and guards bad input', () => {
    expect(guaranteedPaymentAmount(1.333, 50)).toBe(66.65);
    expect(guaranteedPaymentAmount(0)).toBe(0);
    expect(guaranteedPaymentAmount(Number.NaN)).toBe(0);
  });
});

import { mileageAmount, mileageRateForDate, mileageRateLabel } from './config';

describe('mileageRateForDate', () => {
  it('uses 72.5c for Jan-Jun 2026', () => {
    expect(mileageRateForDate('2026-01-01')).toBe(0.725);
    expect(mileageRateForDate('2026-06-30')).toBe(0.725);
  });

  it('uses 76c from Jul 2026 onward', () => {
    expect(mileageRateForDate('2026-07-01')).toBe(0.76);
    expect(mileageRateForDate('2026-12-20')).toBe(0.76);
  });

  it('falls back to the latest known rate for future years', () => {
    expect(mileageRateForDate('2027-03-15')).toBe(0.76);
  });

  it('uses the earliest rate for dates before the table starts', () => {
    expect(mileageRateForDate('2025-06-01')).toBe(0.725);
  });
});

describe('mileageAmount', () => {
  it('multiplies miles by rate, rounded to cents', () => {
    expect(mileageAmount(400, 0.76)).toBe(304);
    expect(mileageAmount(123.4, 0.725)).toBe(89.47);
  });

  it('returns 0 for invalid input', () => {
    expect(mileageAmount(0, 0.76)).toBe(0);
    expect(mileageAmount(-5, 0.76)).toBe(0);
    expect(mileageAmount(Number.NaN, 0.76)).toBe(0);
  });
});

describe('mileageRateLabel', () => {
  it('formats whole and half cents', () => {
    expect(mileageRateLabel(0.76)).toBe('76¢/mile');
    expect(mileageRateLabel(0.725)).toBe('72.5¢/mile');
  });
});
