import { describe, expect, it } from 'vitest';
import { shouldLogVisit, visitLogKey } from './visit-log.service';

describe('visit log dedupe', () => {
  it('logs the first visit of the day', () => {
    const key = visitLogKey('user-1', 'dahlheritagehomes.com', '2026-12-24');
    expect(shouldLogVisit(null, key)).toBe(true);
  });
  it('skips a repeat visit the same day on the same host', () => {
    const key = visitLogKey('user-1', 'dahlheritagehomes.com', '2026-12-24');
    expect(shouldLogVisit(key, key)).toBe(false);
  });
  it('logs again on a different host or day', () => {
    const prod = visitLogKey('user-1', 'dahlheritagehomes.com', '2026-12-24');
    expect(
      shouldLogVisit(prod, visitLogKey('user-1', 'staging.dahlheritagehomes.com', '2026-12-24')),
    ).toBe(true);
    expect(shouldLogVisit(prod, visitLogKey('user-1', 'dahlheritagehomes.com', '2026-12-25'))).toBe(
      true,
    );
  });
});
