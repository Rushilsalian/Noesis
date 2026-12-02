import { describe, expect, it } from 'vitest';
import { createApiClient } from '../api-client';
import { EMBED_ERROR_CODES, ALL_CODES_CLASSIFIED } from '../codes';
import { Limiter } from '../controller';
import { TokenManager } from '../token-manager';
import { DASH_ID, FAR_FUTURE, errorResponse, makeToken, mockFetch } from './helpers';

describe('error codes', () => {
  it('is classified against shared ApiErrorCode (compile-time) and has no duplicates', () => {
    expect(ALL_CODES_CLASSIFIED).toBe(true);
    expect(new Set(EMBED_ERROR_CODES).size).toBe(EMBED_ERROR_CODES.length);
  });

  it.each([
    [422, 'dataset_not_embeddable'],
    [502, 'datasource_auth_failed'],
    [409, 'datasource_inactive'],
    [429, 'rate_limited'],
    [413, 'payload_too_large'],
    [403, 'origin_not_allowed'],
    [404, 'not_found'],
    [400, 'validation_failed'],
    [500, 'internal'],
    [504, 'query_timeout'],
  ])('keeps %i %s instead of collapsing to internal', async (status, code) => {
    const m = mockFetch(() => errorResponse(status, code));
    const client = createApiClient({
      baseUrl: 'https://x.example',
      tokens: new TokenManager({ token: makeToken({ exp: FAR_FUTURE }) }),
      fetch: m.fetch,
    });
    await expect(client.query({ kind: 'filter_options', filterId: 'region' })).rejects.toMatchObject({ code });
  });
});

describe('Limiter', () => {
  it('never exceeds the cap under a deterministic schedule', async () => {
    const limiter = new Limiter(6);
    const signal = new AbortController().signal;
    let active = 0;
    let peak = 0;
    const releases: (() => void)[] = [];
    const start = () =>
      limiter.run(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise<void>((r) => releases.push(r));
        active -= 1;
      }, signal);
    const tasks = Array.from({ length: 30 }, start);
    const tick = () => new Promise<void>((r) => queueMicrotask(r));
    for (let round = 0; round < 200 && releases.length + active > 0 || round < 3; round += 1) {
      await tick();
      await tick();
      // release in a fixed order, one at a time, letting waiters start between releases
      const r = releases.shift();
      if (r) {
        r();
        // A caller arriving in the same tick as a release must not steal past the cap.
        if (round < 20) tasks.push(start());
      }
      expect(active).toBeLessThanOrEqual(6);
    }
    // release any stragglers
    while (releases.length > 0 || active > 0) {
      releases.shift()?.();
      await tick();
      await tick();
      expect(active).toBeLessThanOrEqual(6);
    }
    await Promise.all(tasks);
    expect(peak).toBe(6);
  });

  it('releases all slots after failures', async () => {
    const limiter = new Limiter(2);
    const signal = new AbortController().signal;
    await Promise.allSettled(Array.from({ length: 5 }, () => limiter.run(async () => Promise.reject(new Error('x')), signal)));
    let running = 0;
    let peak = 0;
    await Promise.all(
      Array.from({ length: 5 }, () =>
        limiter.run(async () => {
          running += 1;
          peak = Math.max(peak, running);
          await Promise.resolve();
          running -= 1;
        }, signal),
      ),
    );
    expect(peak).toBeLessThanOrEqual(2);
  });
});
void DASH_ID;
