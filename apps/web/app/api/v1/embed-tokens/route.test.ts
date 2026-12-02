import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DASHBOARD,
  DATASET,
  WS,
  chartRow,
  datasetRow,
  makeFakeDb,
  type Call,
  type Reply,
} from '../../../../lib/server/embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown, verify: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));
vi.mock('../../../../lib/server/embed-public/api-key-adapter', () => ({ verifyApiKey: h.verify }));

import { rowToChart } from '../../../../lib/server/embed/mappers';
import { loadSigningKeys, verifyEmbedToken } from '../../../../lib/server/embed-public/jwt';
import { resetRateLimits } from '../../../../lib/server/lineage/rate-limit';
import { setLimitStore } from '../../../../lib/server/rate-limit';
import { createMemoryStore } from '../../../../lib/server/rate-limit/memory-store';
import { POST } from './route';

const SIGNING = `v3:${Buffer.alloc(32, 8).toString('base64')}`;
const KEY = `nk_${'a'.repeat(43)}`;
const AKID = '77777777-7777-4777-8777-777777777777';
const FILTER = 'region_f';
const FILTER2 = 'other_f';

const spec = {
  id: DASHBOARD,
  workspaceId: WS,
  name: 'Sales',
  slug: 'sales',
  status: 'published',
  version: 4,
  publishedAt: '2026-12-02T00:00:00.000Z',
  filters: [
    { id: FILTER, label: 'Region', control: 'select', targets: [{ datasetId: DATASET, field: 'region' }] },
    { id: FILTER2, label: 'Region 2', control: 'multi_select', targets: [{ datasetId: DATASET, field: 'region' }] },
  ],
  charts: [rowToChart(chartRow())],
};

let dash: Record<string, unknown> | null;
let dsOver: Record<string, unknown>;
let fake: ReturnType<typeof makeFakeDb>;
const replies = (c: Call): Reply => {
  if (c.table === 'noesis_dashboards') return { data: dash };
  if (c.table === 'noesis_datasets') return { data: [datasetRow(dsOver)] };
  return { data: null };
};

const mint = (body: unknown, headers: Record<string, string> = {}, key: string | null = KEY) =>
  POST(
    new Request('https://noesis.test/api/v1/embed-tokens', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers },
      body: JSON.stringify(body),
    }),
  );
const good = { dashboardId: DASHBOARD, tenantValue: 'acme' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NOESIS_EMBED_SIGNING_KEY', SIGNING);
  vi.stubEnv('VERCEL_ENV', '');
  vi.stubEnv('NOESIS_RATE_LIMIT_IP_SECRET', 'i'.repeat(32));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  resetRateLimits();
  setLimitStore(createMemoryStore());
  h.verify.mockResolvedValue({ apiKeyId: AKID, workspaceId: WS });
  dash = { id: DASHBOARD, status: 'published', published_spec: spec };
  dsOver = {};
  fake = makeFakeDb(replies);
  h.db = fake.db;
});

describe('POST /api/v1/embed-tokens: access', () => {
  it.each([
    ['Origin', { origin: 'https://app.example.com' }],
    ['Sec-Fetch-Site', { 'sec-fetch-site': 'cross-site' }],
  ])('rejects browser requests (%s) with 403 and no CORS headers, before any lookup', async (_n, hdr) => {
    const res = await mint(good, hdr);
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('forbidden');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(h.verify).not.toHaveBeenCalled();
    expect(fake.calls).toHaveLength(0);
  });

  it('accepts a request with the real undici default header set (Node fetch sends sec-fetch-mode: cors)', async () => {
    const res = await mint(good, {
      accept: '*/*',
      'accept-language': '*',
      'sec-fetch-mode': 'cors',
      'user-agent': 'node',
      'accept-encoding': 'gzip, deflate',
    });
    expect(res.status).toBe(201);
  });

  it('a request built by a real fetch() reaches the handler and is minted', async () => {
    const { createServer } = await import('node:http');
    const server = createServer((incoming, out) => {
      const chunks: Buffer[] = [];
      incoming.on('data', (c: Buffer) => chunks.push(c));
      incoming.on('end', async () => {
        const headers = new Headers();
        for (const [k, v] of Object.entries(incoming.headers)) if (typeof v === 'string') headers.set(k, v);
        const r = await POST(new Request('https://noesis.test/api/v1/embed-tokens', { method: 'POST', headers, body: Buffer.concat(chunks) }));
        out.writeHead(r.status, { 'content-type': 'application/json' });
        out.end(await r.text());
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const addr = server.address() as { port: number };
      const res = await fetch(`http://127.0.0.1:${addr.port}/`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
        body: JSON.stringify(good),
      });
      expect(res.status).toBe(201);
    } finally {
      server.close();
    }
  });

  it('no or malformed key is 401 invalid_api_key without calling verify', async () => {
    for (const k of [null, 'nk_short', `xx_${'a'.repeat(43)}`]) {
      const res = await mint(good, {}, k);
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('invalid_api_key');
    }
    expect(h.verify).not.toHaveBeenCalled();
  });

  it('an unknown or revoked key is 401 invalid_api_key', async () => {
    h.verify.mockResolvedValue(null);
    const res = await mint(good);
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('invalid_api_key');
  });

  it('a key lookup failure is 500, never 401', async () => {
    h.verify.mockRejectedValue(new Error('db down'));
    expect((await mint(good)).status).toBe(500);
  });

  it('is rate limited per key and workspace, failing closed', async () => {
    setLimitStore({ hit: async () => ({ allowed: false, retryAfterS: 7 }) });
    const res = await mint(good);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('7');
    setLimitStore({ hit: async () => Promise.reject(new Error('down')) });
    expect((await mint(good)).status).toBe(429);
  });

  it('never calls noesis_embed_authorize (it denies a null origin)', async () => {
    await mint(good);
    expect(fake.calls.some((c) => c.table === 'noesis_embed_authorize')).toBe(false);
  });
});

describe('POST /api/v1/embed-tokens: dashboard and tenant', () => {
  it('scopes the dashboard lookup to the key workspace', async () => {
    await mint(good);
    const call = fake.calls.find((c) => c.table === 'noesis_dashboards')!;
    expect(call.filters).toContainEqual(['eq:workspace_id', WS]);
    expect(call.filters).toContainEqual(['eq:id', DASHBOARD]);
  });
  it('404 for a dashboard of another workspace (not found in this one)', async () => {
    dash = null;
    expect((await mint(good)).status).toBe(404);
  });
  it('409 dashboard_not_published for a draft', async () => {
    dash = { id: DASHBOARD, status: 'draft', published_spec: null };
    const res = await mint(good);
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('dashboard_not_published');
  });
  it('422 invalid_tenant_value when the tenant does not fit a dataset type', async () => {
    dsOver = { tenant_column_type: 'integer' };
    const res = await mint({ ...good, tenantValue: '12abc' });
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe('invalid_tenant_value');
  });
  it('accepts a numeric string for an integer tenant column, numbers for string columns', async () => {
    dsOver = { tenant_column_type: 'integer' };
    expect((await mint({ ...good, tenantValue: '12' })).status).toBe(201);
    dsOver = {};
    expect((await mint({ ...good, tenantValue: 12 })).status).toBe(201);
  });
  it('422 for a dataset that is not embeddable', async () => {
    dsOver = { embeddable: false, tenant_column: null, tenant_column_type: null };
    const res = await mint(good);
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe('dataset_not_embeddable');
  });
  it.each([
    ['empty', ''],
    ['padded', ' acme'],
    ['control char', 'ac\u0000me'],
    ['format char', 'ac​me'],
    ['too long', 'a'.repeat(129)],
    ['float', 1.5],
    ['unsafe int', 2 ** 60],
  ])('400 for an invalid tenantValue (%s)', async (_n, tenantValue) => {
    expect((await mint({ ...good, tenantValue })).status).toBe(400);
  });
});

describe('POST /api/v1/embed-tokens: filters and lifetime', () => {
  it('default allowed filters are all declared filters', async () => {
    const res = await mint(good);
    expect(res.status).toBe(201);
    const claims = await claimsOf(res);
    expect(claims.allowed_filters).toEqual([FILTER, FILTER2]);
    expect(claims.fixed_filters).toBeUndefined();
  });
  it('fixed filters are removed from the default allowed list and carried in the claims', async () => {
    const claims = await claimsOf(await mint({ ...good, fixedFilters: { [FILTER]: 'West' } }));
    expect(claims.allowed_filters).toEqual([FILTER2]);
    expect(claims.fixed_filters).toEqual({ [FILTER]: 'West' });
  });
  it.each([
    ['unknown allowed filter', { allowedFilters: ['nope'] }],
    ['unknown fixed filter', { fixedFilters: { nope: 'x' } }],
    ['fixed value of the wrong shape (list for select)', { fixedFilters: { [FILTER]: ['a'] } }],
    ['fixed value of the wrong shape (scalar for multi_select)', { fixedFilters: { [FILTER2]: 'a' } }],
  ])('400 for %s', async (_n, extra) => {
    const res = await mint({ ...good, ...extra });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('validation_failed');
  });
  it('400 when a filter is both fixed and allowed', async () => {
    expect((await mint({ ...good, allowedFilters: [FILTER], fixedFilters: { [FILTER]: 'West' } })).status).toBe(400);
  });
  it('400 for an unknown request key (strict)', async () => {
    expect((await mint({ ...good, role: 'admin' })).status).toBe(400);
  });
  it.each([59, 901, 1.5])('400 for expiresIn %s', async (expiresIn) => {
    expect((await mint({ ...good, expiresIn })).status).toBe(400);
  });
  it('honours expiresIn up to 900 s and defaults to 600 s', async () => {
    const a = await claimsOf(await mint({ ...good, expiresIn: 900 }));
    expect(a.exp - a.iat).toBe(900);
    const b = await claimsOf(await mint(good));
    expect(b.exp - b.iat).toBe(600);
  });
});

describe('POST /api/v1/embed-tokens: ordering, size and limits', () => {
  it('authenticates the key before reading or validating the body', async () => {
    h.verify.mockResolvedValue(null);
    const res = await POST(
      new Request('https://noesis.test/api/v1/embed-tokens', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}`, 'content-length': '999999' },
        body: '{not json',
      }),
    );
    expect(res.status).toBe(401);
  });
  it('413 by Content-Length, and by streamed bytes when Content-Length is absent', async () => {
    const big = JSON.stringify({ ...good, userId: 'x'.repeat(20_000) });
    const declared = await POST(
      new Request('https://noesis.test/api/v1/embed-tokens', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}`, 'content-length': String(big.length) },
        body: big,
      }),
    );
    expect(declared.status).toBe(413);
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(big));
        c.close();
      },
    });
    const streamed = await POST(
      new Request('https://noesis.test/api/v1/embed-tokens', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
        body: stream,
        duplex: 'half',
      } as RequestInit),
    );
    expect(streamed.status).toBe(413);
  });
  it('a token over 4 KB is a 400 validation_failed, not a 500', async () => {
    const values = Array.from({ length: 12 }, (_, i) => `${i}`.padEnd(500, 'x'));
    const res = await mint({ ...good, fixedFilters: { [FILTER2]: values } });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('validation_failed');
  });
  it('an empty fixed multi_select is rejected', async () => {
    expect((await mint({ ...good, fixedFilters: { [FILTER2]: [] } })).status).toBe(400);
  });
  it('counts the key bucket before the workspace bucket and stops at the first denial', async () => {
    const seen: number[] = [];
    setLimitStore({ hit: async (_k, l) => (seen.push(l[0]!), { allowed: l[0] !== 600, retryAfterS: 2 }) });
    expect((await mint(good)).status).toBe(429);
    expect(seen).toEqual([600]);
  });
});

describe('POST /api/v1/embed-tokens: the token', () => {
  it('has exactly the specified claims and no CORS headers', async () => {
    const res = await mint({ ...good, userId: 'user-9' });
    expect(res.status).toBe(201);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.clone().json();
    expect(Object.keys(body).sort()).toEqual(['dashboardId', 'expiresAt', 'token']);
    expect(body.dashboardId).toBe(DASHBOARD);
    const c = await claimsOf(res);
    expect(Object.keys(c).sort()).toEqual(
      ['akid', 'allowed_filters', 'aud', 'exp', 'iat', 'iss', 'jti', 'nbf', 'sub', 'tenant_value', 'v', 'ws'].sort(),
    );
    expect(c).toMatchObject({ v: 1, aud: DASHBOARD, ws: WS, akid: AKID, sub: 'u:user-9', tenant_value: 'acme', iss: 'noesis:embed:development' });
    expect(new Date(body.expiresAt).getTime() / 1000).toBe(c.exp);
  });
  it('is anon without a userId, is signed with the current kid, and verifies', async () => {
    const res = await mint(good);
    const { token } = await res.json();
    expect(JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString())).toEqual({ alg: 'HS256', typ: 'JWT', kid: 'v3' });
    const v = await verifyEmbedToken(token, loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: SIGNING }), { audience: DASHBOARD });
    expect(v.ok && v.claims.sub).toBe('anon');
  });
  it('500 without a signing key', async () => {
    vi.stubEnv('NOESIS_EMBED_SIGNING_KEY', '');
    expect((await mint(good)).status).toBe(500);
  });
  it('does not log the token, key or tenant value', async () => {
    await mint({ ...good, tenantValue: 'secret-tenant-xyz' });
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain('secret-tenant-xyz');
    expect(logged).not.toContain(KEY);
  });
});

async function claimsOf(res: Response): Promise<Record<string, unknown> & { exp: number; iat: number; allowed_filters: unknown; fixed_filters?: unknown }> {
  const { token } = (await res.json()) as { token: string };
  return JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString()) as never;
}
