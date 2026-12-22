import { describe, expect, it } from 'vitest';
import { DEFAULT_CATCHUP_MS, parseCatchupWindow } from './catchup';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('parseCatchupWindow', () => {
  it('defaults to 7 days with no argument', () => {
    expect(parseCatchupWindow('/catchup')).toEqual({ ms: DEFAULT_CATCHUP_MS, label: 'the last week' });
    expect(parseCatchupWindow('/summary')).toEqual({ ms: 7 * DAY, label: 'the last week' });
    expect(parseCatchupWindow('/catchup@Dahl_Heritage_Homes_Bot').ms).toBe(7 * DAY);
  });

  it('parses hours, days, and weeks', () => {
    expect(parseCatchupWindow('/catchup 24h')).toEqual({ ms: 24 * HOUR, label: 'the last day' });
    expect(parseCatchupWindow('/catchup 3d')).toEqual({ ms: 3 * DAY, label: 'the last 3 days' });
    expect(parseCatchupWindow('/catchup 2w')).toEqual({ ms: 14 * DAY, label: 'the last 2 weeks' });
    expect(parseCatchupWindow('/catchup 12h').label).toBe('the last 12 hours');
  });

  it('treats a plain number as days', () => {
    expect(parseCatchupWindow('/catchup 5')).toEqual({ ms: 5 * DAY, label: 'the last 5 days' });
    expect(parseCatchupWindow('/summary 1').label).toBe('the last day');
  });

  it('accepts spacing, case, and long unit names', () => {
    expect(parseCatchupWindow('/catchup 3 D').ms).toBe(3 * DAY);
    expect(parseCatchupWindow('/catchup 2 weeks').ms).toBe(14 * DAY);
    expect(parseCatchupWindow('/catchup 6 hours').ms).toBe(6 * HOUR);
  });

  it('clamps to 1 hour minimum and 30 days maximum', () => {
    expect(parseCatchupWindow('/catchup 0.1h')).toEqual({ ms: HOUR, label: 'the last hour' });
    expect(parseCatchupWindow('/catchup 90d')).toEqual({ ms: 30 * DAY, label: 'the last 30 days' });
    expect(parseCatchupWindow('/catchup 52w').ms).toBe(30 * DAY);
  });

  it('falls back to the default for junk', () => {
    for (const text of ['/catchup banana', '/catchup 3x', '/catchup 0d', '/catchup -3d', '']) {
      expect(parseCatchupWindow(text).ms).toBe(DEFAULT_CATCHUP_MS);
    }
  });
});
