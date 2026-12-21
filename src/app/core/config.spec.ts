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
