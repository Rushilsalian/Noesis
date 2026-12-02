import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../api-client';
import { TokenManager } from '../token-manager';
import { CHART_A, DASH_ID, FAR_FUTURE, dashboard, errorResponse, json, makeToken, mockFetch, result } from './helpers';

const BASE = 'https://noesis.example';

function setup(handler: Parameters<typeof mockFetch>[0], tm?: TokenManager) {
  const m = mockFetch(handler);
  const tokens = tm ?? new TokenManager({ token: makeToken({ exp: FAR_FUTURE }) });
  const client = createApiClient({ baseUrl: `${BASE}/`, tokens, fetch: m.fetch });
  return { ...m, tokens, client };
}

describe('api client', () => {
  it('GETs the dashboard with a bearer token, no cookies, CORS mode', async () => {
    const s = setup(() => json(200, dashboard()));
    const d = await s.client.getDashboard(DASH_ID);
    expect(d.name).toBe('Sales');
    const c = s.calls[0]!;
    expect(c.url).toBe(`${BASE}/api/v1/embed/dashboards/${DASH_ID}`);
    expect(c.method).toBe('GET');
    expect(c.headers['authorization']).toBe(`Bearer ${s.tokens.current()}`);
    expect(c.init.credentials).toBe('omit');
    expect(c.init.mode).toBe('cors');
    expect(c.init.body).toBeUndefined();
  });

  it('POSTs chart queries with only kind, chartId and filterValues', async () => {
    const s = setup(() => json(200, result()));
    await s.client.query({ kind: 'chart', chartId: CHART_A, filterValues: { region: 'West' } });
    const c = s.calls[0]!;
    expect(c.url).toBe(`${BASE}/api/v1/embed/query`);
    expect(c.method).toBe('POST');
    expect(c.headers['content-type']).toBe('application/json');
    expect(c.body).toEqual({ kind: 'chart', chartId: CHART_A, filterValues: { region: 'West' } });
    expect(Object.keys(c.body as object).sort()).toEqual(['chartId', 'filterValues', 'kind']);
  });

  it('sends filter_options requests', async () => {
    const s = setup(() => json(200, result([['West'], ['East']])));
    const r = await s.client.query({ kind: 'filter_options', filterId: 'region' });
    expect(r.rows).toHaveLength(2);
    expect(s.calls[0]!.body).toEqual({ kind: 'filter_options', filterId: 'region' });
  });

  it('defaults prefetched to an empty record and validates cached results', async () => {
    const { prefetched: _omit, ...rest } = dashboard();
    void _omit;
    const s = setup(() => json(200, rest));
    expect((await s.client.getDashboard(DASH_ID)).prefetched).toEqual({});

    const s2 = setup(() => json(200, dashboard({ prefetched: { [CHART_A]: result() } })));
    expect((await s2.client.getDashboard(DASH_ID)).prefetched[CHART_A]?.rows).toEqual([[1]]);

    const s3 = setup(() => json(200, { ...dashboard(), prefetched: { [CHART_A]: { rows: 'x' } } }));
    await expect(s3.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('rejects a malformed dashboard', async () => {
    const s = setup(() => json(200, { id: DASH_ID }));
    await expect(s.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('fails fast when the token audience differs from dashboardId', async () => {
    const s = setup(() => json(200, dashboard()), new TokenManager({ token: makeToken({ exp: FAR_FUTURE, aud: 'other' }) }));
    await expect(s.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'invalid_token' });
    expect(s.calls).toHaveLength(0);
  });

  it('maps the error envelope to code, message and requestId', async () => {
    const s = setup(() => errorResponse(403, 'origin_not_allowed', 'req_42'));
    await expect(s.client.query({ kind: 'filter_options', filterId: 'region' })).rejects.toMatchObject({
      code: 'origin_not_allowed',
      requestId: 'req_42',
      message: 'fixed message for origin_not_allowed',
      status: 403,
    });
  });

  it('does not trust unknown codes from the server', async () => {
    const s = setup(() => errorResponse(401, 'made_up'));
    await expect(s.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'invalid_token' });
    const s2 = setup(() => json(500, '<html>'));
    await expect(s2.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'internal' });
  });

  it('reports network failures without leaking the underlying error', async () => {
    const s = setup(() => {
      throw new TypeError('Failed to fetch https://noesis.example?token=secret');
    });
    const err = await s.client.getDashboard(DASH_ID).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'network_error' });
    expect((err as Error).message).not.toContain('secret');
  });

  it('retries once on 502 and on 504, then gives up', async () => {
    let n = 0;
    const s = setup(() => (++n === 1 ? errorResponse(502, 'internal') : json(200, result())));
    await expect(s.client.query({ kind: 'filter_options', filterId: 'region' })).resolves.toBeDefined();
    expect(s.calls).toHaveLength(2);

    const s2 = setup(() => errorResponse(504, 'internal'));
    await expect(s2.client.query({ kind: 'filter_options', filterId: 'region' })).rejects.toMatchObject({ status: 504 });
    expect(s2.calls).toHaveLength(2);
  });

  it('does not retry other statuses', async () => {
    const s = setup(() => errorResponse(500, 'internal'));
    await expect(s.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'internal' });
    expect(s.calls).toHaveLength(1);
  });

  it('refreshes the token once on expired_token and retries with the new one', async () => {
    const fresh = makeToken({ exp: FAR_FUTURE + 100 });
    const getToken = vi.fn(async () => fresh);
    const tm = new TokenManager({ token: makeToken({ exp: FAR_FUTURE }), getToken });
    let n = 0;
    const s = setup(() => (++n === 1 ? errorResponse(401, 'expired_token') : json(200, dashboard())), tm);
    await expect(s.client.getDashboard(DASH_ID)).resolves.toBeDefined();
    expect(getToken).toHaveBeenCalledTimes(1);
    expect(s.calls).toHaveLength(2);
    expect(s.calls[1]!.headers['authorization']).toBe(`Bearer ${fresh}`);
    tm.dispose();
  });

  it('raises expired_token if the retry is also expired (no loop)', async () => {
    const getToken = vi.fn(async () => makeToken({ exp: FAR_FUTURE + 100 }));
    const tm = new TokenManager({ token: makeToken({ exp: FAR_FUTURE }), getToken });
    const s = setup(() => errorResponse(401, 'expired_token'), tm);
    await expect(s.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'expired_token' });
    expect(s.calls).toHaveLength(2);
    expect(getToken).toHaveBeenCalledTimes(1);
    tm.dispose();
  });

  it('raises expired_token without a getToken callback and does not retry', async () => {
    const s = setup(() => errorResponse(401, 'expired_token'));
    await expect(s.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'expired_token' });
    expect(s.calls).toHaveLength(1);
  });

  it('does not refresh for other 401 codes', async () => {
    const getToken = vi.fn(async () => makeToken({ exp: FAR_FUTURE }));
    const tm = new TokenManager({ token: makeToken({ exp: FAR_FUTURE }), getToken });
    const s = setup(() => errorResponse(401, 'invalid_token'), tm);
    await expect(s.client.getDashboard(DASH_ID)).rejects.toMatchObject({ code: 'invalid_token' });
    expect(getToken).not.toHaveBeenCalled();
    tm.dispose();
  });

  it('propagates aborts untouched', async () => {
    const ac = new AbortController();
    const s = setup((c) => {
      const signal = c.init.signal as AbortSignal;
      return new Promise<Response>((_, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    });
    const p = s.client.getDashboard(DASH_ID, ac.signal);
    await new Promise((r) => setTimeout(r, 0));
    ac.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});
