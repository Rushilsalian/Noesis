import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { call, describeError, parseErrorBody, unwrap } from './api';

function mockFetch(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body === undefined ? '' : JSON.stringify(body), { status })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('unwrap', () => {
  it('unwraps envelopes and passes bare bodies', () => {
    expect(unwrap({ items: [1] }, 'items')).toEqual([1]);
    expect(unwrap([1], 'items')).toEqual([1]);
    expect(unwrap({ a: 1 }, 'items')).toEqual({ a: 1 });
  });
});

describe('call', () => {
  it('validates success bodies', async () => {
    mockFetch(200, { items: [1, 2] });
    const r = await call('/x', { schema: z.array(z.number()), key: 'items' });
    expect(r).toMatchObject({ ok: true, data: [1, 2] });
  });
  it('reports bad_response when the schema fails', async () => {
    mockFetch(200, { items: ['a'] });
    const r = await call('/x', { schema: z.array(z.number()), key: 'items' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('bad_response');
  });
  it('parses typed API errors', async () => {
    mockFetch(409, {
      error: {
        code: 'publish_blocked',
        message: 'The dashboard cannot be published yet',
        requestId: 'r1',
        details: [{ path: 'charts.0', message: 'dataset not embeddable' }],
      },
    });
    const r = await call('/x', { method: 'POST', body: {} });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('publish_blocked');
      expect(describeError(r.error)).toContain('charts.0: dataset not embeddable');
      expect(describeError(r.error)).toContain('r1');
    }
  });
  it('maps network failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('boom'))));
    const r = await call('/x');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('network');
  });
  it('falls back by status for non-envelope errors', () => {
    expect(parseErrorBody(403, null).code).toBe('forbidden');
    expect(parseErrorBody(500, '<html>').code).toBe('internal');
  });
});
