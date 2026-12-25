import { describe, expect, it } from 'vitest';
import { intentRedirect, intentShouldConsume, STAGING_MINI_APP_URL } from './intent';

const now = new Date('2026-12-24T22:05:00Z');
const live = { target: 'staging', expires_at: '2026-12-24T22:10:00Z' };

describe('intentRedirect', () => {
  it('redirects a live staging intent seen on production', () => {
    expect(intentRedirect(live, 'dahlheritagehomes.com', now)).toBe(STAGING_MINI_APP_URL);
  });

  it('does not redirect on the staging host (intent satisfied there)', () => {
    expect(intentRedirect(live, 'staging.dahlheritagehomes.com', now)).toBeNull();
  });

  it('does not redirect without an intent', () => {
    expect(intentRedirect(null, 'dahlheritagehomes.com', now)).toBeNull();
    expect(intentRedirect(undefined, 'dahlheritagehomes.com', now)).toBeNull();
  });

  it('does not redirect an expired intent', () => {
    const dead = { target: 'staging', expires_at: '2026-12-24T22:04:59Z' };
    expect(intentRedirect(dead, 'dahlheritagehomes.com', now)).toBeNull();
  });

  it('does not redirect unknown targets or hosts', () => {
    expect(
      intentRedirect(
        { target: 'elsewhere', expires_at: live.expires_at },
        'dahlheritagehomes.com',
        now,
      ),
    ).toBeNull();
    expect(intentRedirect(live, null, now)).toBeNull();
    expect(intentRedirect(live, 'example.com', now)).toBeNull();
  });
});

describe('intentShouldConsume', () => {
  it('consumes any intent row auth sees, live or expired', () => {
    expect(intentShouldConsume(live)).toBe(true);
    expect(intentShouldConsume(null)).toBe(false);
    expect(intentShouldConsume(undefined)).toBe(false);
  });
});
