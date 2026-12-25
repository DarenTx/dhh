import { describe, expect, it } from 'vitest';
import { intentDecision, STAGING_MINI_APP_URL } from './intent';

const now = new Date('2026-12-24T22:05:00Z');
const live = { target: 'staging', expires_at: '2026-12-24T22:10:00Z' };
const money = { target: 'money-2026-12', expires_at: '2026-12-27T22:05:00Z' };
const PROD = 'dahlheritagehomes.com';
const STAGING = 'staging.dahlheritagehomes.com';

describe('intentDecision: staging', () => {
  it('redirects a live staging intent seen on production and consumes it', () => {
    expect(intentDecision(live, PROD, null, now)).toEqual({
      consume: true,
      redirect: STAGING_MINI_APP_URL,
      startParam: null,
    });
  });

  it('consumes without redirecting on the staging host (intent satisfied there)', () => {
    expect(intentDecision(live, STAGING, null, now)).toEqual({
      consume: true,
      redirect: null,
      startParam: null,
    });
  });

  it('does nothing without an intent', () => {
    expect(intentDecision(null, PROD, null, now)).toEqual({
      consume: false,
      redirect: null,
      startParam: null,
    });
    expect(intentDecision(undefined, PROD, null, now).consume).toBe(false);
  });

  it('consumes an expired staging intent without redirecting', () => {
    const dead = { target: 'staging', expires_at: '2026-12-24T22:04:59Z' };
    expect(intentDecision(dead, PROD, null, now)).toEqual({
      consume: true,
      redirect: null,
      startParam: null,
    });
  });

  it('does not redirect unknown hosts, but still consumes', () => {
    expect(intentDecision(live, null, null, now).redirect).toBeNull();
    expect(intentDecision(live, 'example.com', null, now).redirect).toBeNull();
    expect(intentDecision(live, null, null, now).consume).toBe(true);
  });

  it('clears unknown targets without redirecting or routing', () => {
    expect(
      intentDecision({ target: 'elsewhere', expires_at: live.expires_at }, PROD, null, now),
    ).toEqual({ consume: true, redirect: null, startParam: null });
  });
});

describe('intentDecision: statement money routing', () => {
  it('routes a first production open with no start_param to Money at the statement month', () => {
    expect(intentDecision(money, PROD, null, now)).toEqual({
      consume: true,
      redirect: null,
      startParam: 'money-2026-12',
    });
    expect(intentDecision(money, PROD, '', now).startParam).toBe('money-2026-12');
    expect(intentDecision(money, PROD, undefined, now).startParam).toBe('money-2026-12');
  });

  it('lets an explicit deep link win, still consuming the intent', () => {
    expect(intentDecision(money, PROD, 'owed', now)).toEqual({
      consume: true,
      redirect: null,
      startParam: null,
    });
    expect(intentDecision(money, PROD, 'money-2026-11', now).startParam).toBeNull();
  });

  it('neither routes nor consumes on the staging host', () => {
    expect(intentDecision(money, STAGING, null, now)).toEqual({
      consume: false,
      redirect: null,
      startParam: null,
    });
  });

  it('neither routes nor consumes on unknown hosts', () => {
    expect(intentDecision(money, null, null, now).consume).toBe(false);
    expect(intentDecision(money, 'example.com', null, now).consume).toBe(false);
  });

  it('consumes an expired money intent without routing', () => {
    const dead = { target: 'money-2026-12', expires_at: '2026-12-24T22:04:59Z' };
    expect(intentDecision(dead, PROD, null, now)).toEqual({
      consume: true,
      redirect: null,
      startParam: null,
    });
  });

  it('rejects malformed money targets as unknown', () => {
    expect(
      intentDecision({ target: 'money-2026-13', expires_at: money.expires_at }, PROD, null, now),
    ).toEqual({ consume: true, redirect: null, startParam: null });
  });
});
