import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE, signSession, verifySession } from './session';
import { handleTokenRequest, mintForTenant } from './token';

const SECRET = 'x'.repeat(40);
const DASH = '3f0c1c9e-5b1a-4a4e-9a52-0d5f7c1a2b3c';
const KEY = 'nk_' + 'A'.repeat(43);
const ENV = {
  DEMO_SESSION_SECRET: SECRET,
  NOESIS_API_KEY: KEY,
  NOESIS_BASE_URL: 'https://noesis.example',
  NOESIS_DASHBOARD_ID: DASH,
};

function req(opts: { cookie?: string; body?: unknown; headers?: Record<string, string> } = {}): Request {
  return new Request('https://host.example/api/noesis-token', {
    method: 'POST',
    headers: {
      ...(opts.cookie ? { cookie: `${SESSION_COOKIE}=${opts.cookie}` } : {}),
      'content-type': 'application/json',
      ...opts.headers,
    },
    body: JSON.stringify(opts.body ?? {}),
  });
}

const upstreamOk = () =>
  vi.fn(async () => Response.json({ token: 'tok', expiresAt: '2030-01-01T00:00:00.000Z', dashboardId: DASH }, { status: 201 }));

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('session cookie', () => {
  it('round-trips and rejects tampering and unknown tenants', () => {
    const c = signSession('acme', SECRET);
    expect(verifySession(c, SECRET)).toBe('acme');
    expect(verifySession(c.replace('acme', 'globex'), SECRET)).toBeNull();
    expect(verifySession(`initech.${c.split('.')[1]}`, SECRET)).toBeNull();
    expect(verifySession(c, 'y'.repeat(40))).toBeNull();
    expect(verifySession(undefined, SECRET)).toBeNull();
  });
});

describe('handleTokenRequest', () => {
  it('mints for the tenant in the cookie and returns only token and expiry', async () => {
    const f = upstreamOk();
    const res = await handleTokenRequest(req({ cookie: signSession('globex', SECRET) }), ENV, f as unknown as typeof fetch);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ token: 'tok', expiresAt: '2030-01-01T00:00:00.000Z' });
    const [url, init] = f.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.toString()).toBe('https://noesis.example/api/v1/embed-tokens');
    expect(JSON.parse(init.body as string)).toEqual({
      dashboardId: DASH,
      tenantValue: 'globex',
      userId: 'globex-demo-user',
    });
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`);
  });

  it('ignores a tenant supplied in the body or query', async () => {
    const f = upstreamOk();
    const r = new Request('https://host.example/api/noesis-token?tenant=globex&tenantValue=globex', {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE}=${signSession('acme', SECRET)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ tenant: 'globex', tenantValue: 'globex', dashboardId: 'other' }),
    });
    await handleTokenRequest(r, ENV, f as unknown as typeof fetch);
    const init = (f.mock.calls[0] as unknown as [URL, RequestInit])[1];
    expect(JSON.parse(init.body as string)).toMatchObject({ tenantValue: 'acme', dashboardId: DASH });
  });

  it('401s without a valid cookie and never calls upstream', async () => {
    const f = upstreamOk();
    for (const cookie of [undefined, 'acme.forged', `acme.${'a'.repeat(43)}`]) {
      const res = await handleTokenRequest(req(cookie ? { cookie, body: { tenant: 'acme' } } : { body: { tenant: 'acme' } }), ENV, f as unknown as typeof fetch);
      expect(res.status).toBe(401);
    }
    expect(f).not.toHaveBeenCalled();
  });

  it.each(['DEMO_SESSION_SECRET', 'NOESIS_API_KEY', 'NOESIS_BASE_URL', 'NOESIS_DASHBOARD_ID'])(
    'fails closed when %s is missing',
    async (name) => {
      const f = upstreamOk();
      const env: Record<string, string | undefined> = { ...ENV, [name]: undefined };
      const res = await handleTokenRequest(req({ cookie: signSession('acme', SECRET) }), env, f as unknown as typeof fetch);
      expect(res.status).toBe(500);
      expect(f).not.toHaveBeenCalled();
    },
  );

  it('fails closed on a short secret or invalid dashboard id', async () => {
    const f = upstreamOk();
    const c = signSession('acme', SECRET);
    expect((await handleTokenRequest(req({ cookie: c }), { ...ENV, DEMO_SESSION_SECRET: 'short' }, f as unknown as typeof fetch)).status).toBe(500);
    expect((await handleTokenRequest(req({ cookie: c }), { ...ENV, NOESIS_DASHBOARD_ID: 'nope' }, f as unknown as typeof fetch)).status).toBe(500);
    expect(f).not.toHaveBeenCalled();
  });

  it('does not leak upstream errors, the key, or the token', async () => {
    const leaky = vi.fn(async () =>
      Response.json({ error: { code: 'invalid_api_key', message: `bad key ${KEY} secret-detail` } }, { status: 401 }),
    );
    const res = await handleTokenRequest(req({ cookie: signSession('acme', SECRET) }), ENV, leaky as unknown as typeof fetch);
    const text = await res.text();
    expect(res.status).toBe(502);
    expect(text).not.toContain('secret-detail');
    expect(text).not.toContain(KEY);
    expect(text).toContain('token_unavailable');
  });

  it('maps a network failure to a generic 502', async () => {
    const boom = vi.fn(async () => {
      throw new Error(`connect failed with ${KEY}`);
    });
    const res = await handleTokenRequest(req({ cookie: signSession('acme', SECRET) }), ENV, boom as unknown as typeof fetch);
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain(KEY);
  });

  it('rejects malformed upstream success bodies', async () => {
    const f = vi.fn(async () => Response.json({ nope: true }, { status: 201 }));
    const res = await handleTokenRequest(req({ cookie: signSession('acme', SECRET) }), ENV, f as unknown as typeof fetch);
    expect(res.status).toBe(502);
  });

  it('rejects cross-site browser requests', async () => {
    const f = upstreamOk();
    const res = await handleTokenRequest(
      req({ cookie: signSession('acme', SECRET), headers: { 'sec-fetch-site': 'cross-site' } }),
      ENV,
      f as unknown as typeof fetch,
    );
    expect(res.status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('mintForTenant (server-render first token)', () => {
  it('mints for the given tenant without any request, cookie or Origin header', async () => {
    const f = upstreamOk();
    const r = await mintForTenant('acme', ENV, f as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, token: 'tok', expiresAt: '2030-01-01T00:00:00.000Z' });
    const [, init] = f.mock.calls[0] as unknown as [URL, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(Object.keys(headers).map((h) => h.toLowerCase()).sort()).toEqual(['authorization', 'content-type']);
    expect(JSON.parse(init.body as string)).toMatchObject({ tenantValue: 'acme', userId: 'acme-demo-user' });
  });

  it('fails closed without calling upstream when the demo is not configured', async () => {
    const f = upstreamOk();
    for (const missing of ['NOESIS_API_KEY', 'NOESIS_BASE_URL', 'NOESIS_DASHBOARD_ID'] as const) {
      const env = { ...ENV, [missing]: undefined };
      const r = await mintForTenant('acme', env, f as unknown as typeof fetch);
      expect(r).toMatchObject({ ok: false, status: 500, code: 'not_configured' });
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('returns a generic failure (no upstream detail) so the page can fall back to getToken', async () => {
    const f = vi.fn(async () => Response.json({ error: { code: 'invalid_api_key', message: KEY } }, { status: 401 }));
    const r = await mintForTenant('globex', ENV, f as unknown as typeof fetch);
    expect(r).toEqual({ ok: false, status: 502, code: 'token_unavailable', message: 'Could not get a dashboard token.' });
    expect(JSON.stringify(r)).not.toContain(KEY);
  });
});
