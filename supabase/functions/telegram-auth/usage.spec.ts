import { describe, expect, it } from 'vitest';
import { miniAppOpenRow, sanitizeHost } from './usage';

describe('miniAppOpenRow', () => {
  it('builds a row for a successful open with a deep link', () => {
    expect(miniAppOpenRow(111, 'user-uuid', 'Kindra', 'money-2026-12')).toEqual({
      telegram_user_id: 111,
      user_id: 'user-uuid',
      display_name: 'Kindra',
      start_param: 'money-2026-12',
      host: null,
    });
  });
  it('stores null start_param for a plain open', () => {
    expect(miniAppOpenRow(111, 'user-uuid', 'Daren', null).start_param).toBeNull();
    expect(miniAppOpenRow(111, 'user-uuid', 'Daren', '  ').start_param).toBeNull();
  });
  it('truncates an over-long start_param', () => {
    const row = miniAppOpenRow(111, 'user-uuid', 'Dedra', 'x'.repeat(200));
    expect(row.start_param).toHaveLength(64);
  });
  it('records the serving host, normalized', () => {
    expect(miniAppOpenRow(111, 'u', 'Daren', null, 'dahlheritagehomes.com').host).toBe(
      'dahlheritagehomes.com',
    );
    expect(miniAppOpenRow(111, 'u', 'Daren', null, ' Staging.DahlHeritageHomes.com ').host).toBe(
      'staging.dahlheritagehomes.com',
    );
  });
  it('keeps other plausible hostnames but rejects junk', () => {
    expect(sanitizeHost('preview.example.com')).toBe('preview.example.com');
    expect(sanitizeHost('not a host!!')).toBeNull();
    expect(sanitizeHost('')).toBeNull();
    expect(sanitizeHost(null)).toBeNull();
    expect(sanitizeHost(42)).toBeNull();
    expect(sanitizeHost('a'.repeat(200) + '.com')).toBeNull();
  });
});
