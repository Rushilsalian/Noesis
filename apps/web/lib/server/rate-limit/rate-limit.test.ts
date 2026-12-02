import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));

import { enforceRateLimit, QUERY_PREVIEW_LIMIT } from '../datasources/rate-limit';
import { allowUnauthenticatedFailure, bucketKey, ipBucketId, rateLimitHit, setLimitStore, type LimitStore } from './index';
import { createMemoryStore } from './memory-store';

afterEach(() => setLimitStore(null));

describe('bucket keys', () => {
  it('are sha256 hex of the namespaced id, never the raw id', () => {
    const k = bucketKey('embed.jti', 'abc');
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(k).not.toContain('abc');
    expect(bucketKey('embed.akid', 'abc')).not.toBe(k);
  });
  it('IP ids are keyed HMACs, collapsed to one bucket without a secret', () => {
    const req = (ip: string) => new Request('https://x.test', { headers: { 'x-forwarded-for': ip } });
    const secret = 's'.repeat(32);
    const a = ipBucketId(req('1.2.3.4'), secret);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain('1.2.3.4');
    expect(ipBucketId(req('1.2.3.5'), secret)).not.toBe(a);
    expect(ipBucketId(req('1.2.3.4'), '')).toBe('unkeyed');
  });
});

describe('rateLimitHit', () => {
  it('passes hashed keys and limits to the store and allows within the limit', async () => {
    const hit = vi.fn().mockResolvedValue({ allowed: true, retryAfterS: 10 });
    setLimitStore({ hit });
    expect(await rateLimitHit([{ bucket: 'b', id: 'i', limit: 5 }], 60)).toEqual({ state: 'ok' });
    expect(hit).toHaveBeenCalledWith([bucketKey('b', 'i')], [5], 60);
  });

  it('reports limited with Retry-After seconds', async () => {
    setLimitStore({ hit: async () => ({ allowed: false, retryAfterS: 17 }) });
    expect(await rateLimitHit([{ bucket: 'b', id: 'i', limit: 1 }])).toEqual({ state: 'limited', retryAfterS: 17 });
  });

  it.each([
    ['rpc error', async () => Promise.reject(new Error('db down'))],
    ['malformed reply', async () => ({}) as never],
    ['null reply', async () => null as never],
  ])('fails closed on %s', async (_n, hit) => {
    setLimitStore({ hit } as LimitStore);
    expect((await rateLimitHit([{ bucket: 'b', id: 'i', limit: 5 }])).state).toBe('unavailable');
  });

  it('fails closed on invalid input (0 or 5 keys, duplicates)', async () => {
    const store = createMemoryStore();
    setLimitStore(store);
    expect((await rateLimitHit([])).state).toBe('unavailable');
    const five = Array.from({ length: 5 }, (_, i) => ({ bucket: 'b', id: String(i), limit: 1 }));
    expect((await rateLimitHit(five)).state).toBe('unavailable');
    expect((await rateLimitHit([{ bucket: 'b', id: 'i', limit: 1 }, { bucket: 'b', id: 'i', limit: 1 }])).state).toBe('unavailable');
    expect(store.calls).toBe(0);
  });

  it('memory store counts per window and denies over the limit', async () => {
    setLimitStore(createMemoryStore());
    const l = [{ bucket: 'b', id: 'i', limit: 2 }];
    expect((await rateLimitHit(l)).state).toBe('ok');
    expect((await rateLimitHit(l)).state).toBe('ok');
    expect((await rateLimitHit(l)).state).toBe('limited');
  });
});

describe('enforceRateLimit (console routes)', () => {
  it('429 with Retry-After when over the limit and when the limiter is down', async () => {
    setLimitStore({ hit: async () => ({ allowed: false, retryAfterS: 9 }) });
    const limited = await enforceRateLimit(QUERY_PREVIEW_LIMIT, 'u', 'w');
    expect(limited).toMatchObject({ ok: false, status: 429, code: 'rate_limited', retryAfterS: 9 });
    setLimitStore({ hit: async () => Promise.reject(new Error('down')) });
    expect(await enforceRateLimit(QUERY_PREVIEW_LIMIT, 'u', 'w')).toMatchObject({ ok: false, status: 429, code: 'rate_limited' });
  });
  it('null when allowed', async () => {
    setLimitStore(createMemoryStore());
    expect(await enforceRateLimit(QUERY_PREVIEW_LIMIT, 'u', 'w')).toBeNull();
  });
});

describe('IP secret', () => {
  const req = new Request('https://x.test', { headers: { 'x-forwarded-for': '1.2.3.4' } });
  it('requires at least 32 characters', () => {
    expect(ipBucketId(req, 'short-secret')).toBe('unkeyed');
    expect(ipBucketId(req, 'k'.repeat(32))).toMatch(/^[0-9a-f]{64}$/);
  });
  it('production without a usable secret denies unauthenticated failures (fail closed)', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('NOESIS_RATE_LIMIT_IP_SECRET', '');
    expect(allowUnauthenticatedFailure(req)).toBe(false);
    vi.stubEnv('NOESIS_RATE_LIMIT_IP_SECRET', 'short');
    expect(allowUnauthenticatedFailure(req)).toBe(false);
    vi.stubEnv('NOESIS_RATE_LIMIT_IP_SECRET', 'k'.repeat(32));
    expect(allowUnauthenticatedFailure(req)).toBe(true);
    vi.unstubAllEnvs();
  });
  it('outside production a missing secret falls back to one shared bucket', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('NOESIS_RATE_LIMIT_IP_SECRET', '');
    expect(allowUnauthenticatedFailure(req, 5_000_000)).toBe(true);
    vi.unstubAllEnvs();
  });
});
