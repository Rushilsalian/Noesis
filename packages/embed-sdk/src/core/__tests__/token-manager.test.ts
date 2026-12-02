import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenManager, REFRESH_LEAD_MS } from '../token-manager';
import { decodeClaims } from '../jwt';
import { makeToken } from './helpers';

const NOW = Date.UTC(2026, 11, 2, 10, 0, 0);
const nowSec = NOW / 1000;

describe('decodeClaims', () => {
  it('reads exp and aud without verifying', () => {
    expect(decodeClaims(makeToken({ exp: 1234, aud: 'x' }))).toEqual({ exp: 1234, aud: 'x' });
  });
  it('returns null for malformed tokens', () => {
    expect(decodeClaims('nope')).toBeNull();
    expect(decodeClaims('a.b.c')).toBeNull();
    expect(decodeClaims(`a.${Buffer.from('{"x":1}').toString('base64url')}.c`)).toBeNull();
  });
});

describe('TokenManager refresh timing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('fires onTokenExpiring then getToken exactly 60 s before exp', async () => {
    const order: string[] = [];
    const next = makeToken({ exp: nowSec + 1200 });
    const getToken = vi.fn(async () => {
      order.push('getToken');
      return next;
    });
    const onExpiring = vi.fn(() => order.push('expiring'));
    const tm = new TokenManager({ token: makeToken({ exp: nowSec + 600 }), getToken, onExpiring });

    await vi.advanceTimersByTimeAsync(600_000 - REFRESH_LEAD_MS - 1);
    expect(getToken).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(getToken).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['expiring', 'getToken']);
    expect(onExpiring).toHaveBeenCalledWith({ expiresAt: new Date((nowSec + 600) * 1000).toISOString() });
    expect(tm.current()).toBe(next);
    tm.dispose();
  });

  it('reschedules for the new token after a refresh', async () => {
    const t2 = makeToken({ exp: nowSec + 1200 });
    const t3 = makeToken({ exp: nowSec + 1800 });
    const getToken = vi.fn().mockResolvedValueOnce(t2).mockResolvedValueOnce(t3);
    const tm = new TokenManager({ token: makeToken({ exp: nowSec + 600 }), getToken });
    await vi.advanceTimersByTimeAsync(540_000);
    expect(getToken).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_140_000 - 540_000);
    expect(getToken).toHaveBeenCalledTimes(2);
    expect(tm.current()).toBe(t3);
    tm.dispose();
  });

  it('refreshes immediately when the token is already inside the 60 s window', async () => {
    const getToken = vi.fn(async () => makeToken({ exp: nowSec + 600 }));
    const tm = new TokenManager({ token: makeToken({ exp: nowSec + 30 }), getToken });
    await vi.advanceTimersByTimeAsync(0);
    expect(getToken).toHaveBeenCalledTimes(1);
    tm.dispose();
  });

  it('only warns when there is no getToken', async () => {
    const onExpiring = vi.fn();
    const tm = new TokenManager({ token: makeToken({ exp: nowSec + 120 }), onExpiring });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onExpiring).toHaveBeenCalledTimes(1);
    await expect(tm.get()).resolves.toContain('.');
    await vi.advanceTimersByTimeAsync(120_000);
    await expect(tm.get()).rejects.toMatchObject({ code: 'expired_token' });
    tm.dispose();
  });

  it('reports a failing getToken through onRefreshError', async () => {
    const onRefreshError = vi.fn();
    const tm = new TokenManager({
      token: makeToken({ exp: nowSec + 120 }),
      getToken: async () => {
        throw new Error('boom secret');
      },
      onRefreshError,
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onRefreshError).toHaveBeenCalledTimes(1);
    expect(onRefreshError.mock.calls[0]?.[0]).toMatchObject({ code: 'unauthenticated' });
    expect(onRefreshError.mock.calls[0]?.[0].message).not.toContain('secret');
    tm.dispose();
  });

  it('deduplicates concurrent refreshes and get() waits for a stale token', async () => {
    let calls = 0;
    const getToken = vi.fn(async () => {
      calls += 1;
      return makeToken({ exp: nowSec + 900 + calls });
    });
    const tm = new TokenManager({ getToken });
    const [a, b] = await Promise.all([tm.get(), tm.get()]);
    expect(a).toBe(b);
    expect(getToken).toHaveBeenCalledTimes(1);
    tm.dispose();
  });

  it('setToken replaces the timer and dispose cancels it', async () => {
    const getToken = vi.fn(async () => makeToken({ exp: nowSec + 5000 }));
    const tm = new TokenManager({ token: makeToken({ exp: nowSec + 120 }), getToken });
    tm.setToken(makeToken({ exp: nowSec + 3000 }));
    await vi.advanceTimersByTimeAsync(200_000);
    expect(getToken).not.toHaveBeenCalled();
    tm.dispose();
    await vi.advanceTimersByTimeAsync(5_000_000);
    expect(getToken).not.toHaveBeenCalled();
    expect(tm.current()).toBeNull();
  });

  it('rejects an empty token from getToken', async () => {
    const tm = new TokenManager({ getToken: async () => '' });
    await expect(tm.refresh()).rejects.toMatchObject({ code: 'invalid_token' });
    tm.dispose();
  });
});
