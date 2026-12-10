import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DASHBOARD,
  DATASET,
  WS,
  chartRow,
  datasetRow,
  datasourceRow,
  makeFakeDb,
  type Call,
  type Reply,
} from '../../../../lib/server/embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));

import { rowToChart } from '../../../../lib/server/embed/mappers';
import { configureEmbedEngine } from '../../../../lib/server/embed/engine';
import { resetSigningKeyCache } from '../../../../lib/server/embed-public/common';
import { tenantBucketId } from '../../../../lib/server/embed-public/common';
import { loadSigningKeys, signEmbedToken, type UnsignedClaims } from '../../../../lib/server/embed-public/jwt';
import { setLimitStore } from '../../../../lib/server/rate-limit';
import { createMemoryStore } from '../../../../lib/server/rate-limit/memory-store';
import { resetRateLimits } from '../../../../lib/server/lineage/rate-limit';
import { GET as GET_DASH, OPTIONS as OPTIONS_DASH } from './dashboards/[id]/route';
import { OPTIONS as OPTIONS_Q, POST as POST_Q } from './query/route';

const SIGNING = `v1:${Buffer.alloc(32, 5).toString('base64')}`;
const AKID = '77777777-7777-4777-8777-777777777777';
const ORIGIN = 'https://app.example.com';
const FILTER = 'region_f';

const spec = {
  id: DASHBOARD,
  workspaceId: WS,
  name: 'Sales',
  slug: 'sales',
  status: 'published',
  version: 4,
  publishedAt: '2026-12-02T00:00:00.000Z',
  filters: [{ id: FILTER, label: 'Region', control: 'select', targets: [{ datasetId: DATASET, field: 'region' }] }],
  charts: [rowToChart(chartRow())],
};

let authz: { status: string } | 'error';
const execute = vi.fn();

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_embed_authorize':
      return authz === 'error'
        ? { error: { code: 'XX000' } }
        : { data: [{ status: authz.status, published_spec: authz.status === 'ok' ? spec : null, published_version: 4 }] };
    case 'noesis_datasets':
      return { data: c.filters.some(([k]) => k.startsWith('in:')) ? [datasetRow()] : datasetRow() };
    case 'noesis_datasources':
      return { data: datasourceRow() };
    default:
      return { data: null };
  }
};
let fake: ReturnType<typeof makeFakeDb>;

async function token(over: Partial<UnsignedClaims> = {}, aud = DASHBOARD): Promise<string> {
  const t = await signEmbedToken(
    { v: 1, aud, sub: 'anon', ws: WS, akid: AKID, tenant_value: 'acme', allowed_filters: [FILTER], ...over },
    600,
    loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: SIGNING }),
  );
  return t.token;
}

const headers = (tok: string | null, origin: string | null = ORIGIN): Record<string, string> => ({
  ...(tok ? { authorization: `Bearer ${tok}` } : {}),
  ...(origin ? { origin } : {}),
  'content-type': 'application/json',
});
const getDash = (tok: string | null, id = DASHBOARD, origin: string | null = ORIGIN) =>
  GET_DASH(new Request(`https://noesis.test/api/v1/embed/dashboards/${id}`, { headers: headers(tok, origin) }), {
    params: Promise.resolve({ id }),
  });
const postQ = (tok: string | null, body: unknown, origin: string | null = ORIGIN) =>
  POST_Q(
    new Request('https://noesis.test/api/v1/embed/query', {
      method: 'POST',
      headers: headers(tok, origin),
      body: JSON.stringify(body),
    }),
  );
const authzCalls = () => fake.calls.filter((c) => c.table === 'noesis_embed_authorize');

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NOESIS_EMBED_SIGNING_KEY', SIGNING);
  vi.stubEnv('VERCEL_ENV', '');
  vi.stubEnv('NOESIS_RATE_LIMIT_IP_SECRET', 'i'.repeat(32));
  vi.stubEnv('NOESIS_TENANT_HASH_SECRET', 'h'.repeat(32));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  resetSigningKeyCache();
  resetRateLimits();
  setLimitStore(createMemoryStore());
  authz = { status: 'ok' };
  fake = makeFakeDb(replies);
  h.db = fake.db;
  execute.mockResolvedValue({ columns: ['region', 'orders'], rows: [['West', 5]], truncated: false });
  configureEmbedEngine({ getConnector: async () => ({ dialect: 'postgres', execute }) });
});

describe('preflight', () => {
  it('answers 204 uniformly, echoing any origin, with no credentials', () => {
    for (const fn of [OPTIONS_DASH, OPTIONS_Q]) {
      const res = fn(new Request('https://noesis.test/x', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }));
      expect(res.status).toBe(204);
      expect(res.headers.get('access-control-allow-origin')).toBe('https://evil.example');
      expect(res.headers.get('access-control-allow-methods')).toBe('GET, POST');
      expect(res.headers.get('access-control-allow-headers')).toBe('authorization, content-type');
      expect(res.headers.get('access-control-max-age')).toBe('600');
      expect(res.headers.get('vary')).toBe('Origin');
      expect(res.headers.get('access-control-allow-credentials')).toBeNull();
    }
    expect(fake.calls).toHaveLength(0);
  });
});

describe('token verification comes first, with uniform 401s', () => {
  it('no bearer, garbage and forged tokens: 401 invalid_token, no database work', async () => {
    const good = await token();
    const forged = `${good.split('.').slice(0, 2).join('.')}.${Buffer.from('z'.repeat(32)).toString('base64url')}`;
    for (const t of [null, 'garbage', forged]) {
      const res = await getDash(t);
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('invalid_token');
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
    }
    expect(fake.calls).toHaveLength(0);
  });

  it('wrong audience in the path is the same invalid_token', async () => {
    const other = '99999999-9999-4999-8999-999999999999';
    const res = await getDash(await token(), other);
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('invalid_token');
    expect(authzCalls()).toHaveLength(0);
  });

  it('a token for another environment (iss) is invalid_token', async () => {
    const t = await signEmbedToken(
      { v: 1, aud: DASHBOARD, sub: 'anon', ws: WS, akid: AKID, tenant_value: 'acme', allowed_filters: [] },
      600,
      loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: SIGNING }),
      { issuer: 'noesis:embed:preview' },
    );
    expect((await getDash(t.token)).status).toBe(401);
  });

  it('a missing signing key is a 500, never a pass', async () => {
    vi.stubEnv('NOESIS_EMBED_SIGNING_KEY', '');
    resetSigningKeyCache();
    expect((await getDash(await token())).status).toBe(500);
  });
});

describe('authorize result mapping', () => {
  it('passes only claim values and the request Origin to noesis_embed_authorize', async () => {
    await getDash(await token());
    expect(authzCalls()[0]?.values).toEqual({
      p_workspace_id: WS,
      p_dashboard_id: DASHBOARD,
      p_api_key_id: AKID,
      p_origin: ORIGIN,
    });
  });

  it('a missing Origin is sent as an empty origin and denied by the function (403)', async () => {
    authz = { status: 'origin_not_allowed' };
    const res = await getDash(await token(), DASHBOARD, null);
    expect(authzCalls()[0]?.values).toMatchObject({ p_origin: '' });
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('origin_not_allowed');
  });

  it.each([
    ['key_revoked', 401, 'invalid_token', false],
    ['not_found', 404, 'not_found', false],
    ['origin_not_allowed', 403, 'origin_not_allowed', false],
  ])('%s -> %i %s', async (status, http, code, acao) => {
    authz = { status };
    const res = await getDash(await token());
    expect(res.status).toBe(http);
    expect((await res.json()).error.code).toBe(code);
    expect(res.headers.get('access-control-allow-origin') !== null).toBe(acao);
  });

  it('an unexpected authorize status or rpc error denies (500), never passes', async () => {
    authz = { status: 'weird' };
    expect((await getDash(await token())).status).toBe(500);
    authz = 'error';
    expect((await getDash(await token())).status).toBe(500);
  });
});

describe('rate limits fail closed', () => {
  it('429 with Retry-After when limited, and the authorized origin may read it', async () => {
    setLimitStore({ hit: async () => ({ allowed: false, retryAfterS: 12 }) });
    const res = await getDash(await token());
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('12');
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
  it('429 when the limiter errors (never allowed)', async () => {
    setLimitStore({ hit: async () => Promise.reject(new Error('down')) });
    const res = await postQ(await token(), { kind: 'chart', chartId: CHART });
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
    expect(execute).not.toHaveBeenCalled();
  });
  it('counts buckets one at a time, narrow to wide (jti, tenant, key), each hashed', async () => {
    const hit = vi.fn().mockResolvedValue({ allowed: true, retryAfterS: 1 });
    setLimitStore({ hit });
    await getDash(await token());
    expect(hit.mock.calls.map((c) => [c[0].length, c[1], c[2]])).toEqual([
      [1, [300], 60],
      [1, [1200], 60],
      [1, [30000], 60],
    ]);
    for (const c of hit.mock.calls) expect(c[0][0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('a denied narrower bucket never increments a wider one', async () => {
    const seen: number[] = [];
    setLimitStore({
      hit: async (_k, limits) => {
        seen.push(limits[0]!);
        return { allowed: limits[0] !== 1200, retryAfterS: 3 };
      },
    });
    expect((await getDash(await token())).status).toBe(429);
    expect(seen).toEqual([300, 1200]);
  });

  it('nothing shared is counted when authorize denies (disallowed origin)', async () => {
    authz = { status: 'origin_not_allowed' };
    const seen: number[] = [];
    setLimitStore({ hit: async (_k, limits) => (seen.push(limits[0]!), { allowed: true, retryAfterS: 1 }) });
    expect((await getDash(await token())).status).toBe(403);
    expect(seen).toEqual([300]); // only the token's own jti bucket
  });

  it('a limiter failure on any bucket denies', async () => {
    let n = 0;
    setLimitStore({ hit: async () => (++n === 3 ? Promise.reject(new Error('down')) : { allowed: true, retryAfterS: 1 }) });
    expect((await getDash(await token())).status).toBe(429);
  });
});

describe('tenant bucket ids', () => {
  it('are keyed hashes of the coerced string value: 12 and "12" share a bucket, the raw value is absent', () => {
    vi.stubEnv('NOESIS_TENANT_HASH_SECRET', 'h'.repeat(32));
    const a = tenantBucketId(WS, 12);
    expect(tenantBucketId(WS, '12')).toBe(a);
    expect(tenantBucketId(WS, 13)).not.toBe(a);
    expect(a).not.toContain('12');
    vi.stubEnv('NOESIS_TENANT_HASH_SECRET', 'g'.repeat(32));
    expect(tenantBucketId(WS, 12)).not.toBe(a);
    vi.unstubAllEnvs();
  });
});

describe('request body caps', () => {
  it('counts bytes, not characters, and rejects before parsing', async () => {
    const body = JSON.stringify({ kind: 'chart', chartId: CHART, filterValues: { [FILTER]: 'é'.repeat(9000) } }); // ~18 KB, ~9 K chars
    const res = await POST_Q(
      new Request('https://noesis.test/api/v1/embed/query', {
        method: 'POST',
        headers: { ...headers(await token()), 'content-length': '5' },
        body,
      }),
    );
    expect(res.status).toBe(413);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('tenant hash secret is required (fail closed)', () => {
  it.each(['', 'short'])('a missing or short secret (%j) is a 500 with no database work', async (secret) => {
    vi.stubEnv('NOESIS_TENANT_HASH_SECRET', secret);
    const res = await getDash(await token());
    expect(res.status).toBe(500);
    expect(fake.calls).toHaveLength(0);
    expect(() => tenantBucketId(WS, 'x')).toThrow();
  });
});

describe('expired tokens', () => {
  it('older than 900 s past exp: expired_token with no database work and no ACAO', async () => {
    const old = (
      await signEmbedToken(
        { v: 1, aud: DASHBOARD, sub: 'anon', ws: WS, akid: AKID, tenant_value: 'acme', allowed_filters: [] },
        60,
        loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: SIGNING }),
        { nowMs: Date.now() - 2 * 3600_000 },
      )
    ).token;
    const hit = vi.fn().mockResolvedValue({ allowed: true, retryAfterS: 1 });
    setLimitStore({ hit });
    const res = await getDash(old);
    expect((await res.json()).error.code).toBe('expired_token');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(fake.calls).toHaveLength(0);
    expect(hit).not.toHaveBeenCalled();
  });
  it('within the window: authorize runs and the jti bucket is counted; a limiter failure drops ACAO', async () => {
    const recent = (
      await signEmbedToken(
        { v: 1, aud: DASHBOARD, sub: 'anon', ws: WS, akid: AKID, tenant_value: 'acme', allowed_filters: [] },
        60,
        loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: SIGNING }),
        { nowMs: Date.now() - 300_000 },
      )
    ).token;
    const hit = vi.fn().mockResolvedValue({ allowed: true, retryAfterS: 1 });
    setLimitStore({ hit });
    const ok = await getDash(recent);
    expect(ok.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(authzCalls()).toHaveLength(1);
    expect(hit.mock.calls).toHaveLength(1);
    expect(hit.mock.calls[0]![1]).toEqual([300]);
    setLimitStore({ hit: async () => Promise.reject(new Error('down')) });
    expect((await getDash(recent)).headers.get('access-control-allow-origin')).toBeNull();
  });

  const expired = async () =>
    (
      await signEmbedToken(
        { v: 1, aud: DASHBOARD, sub: 'anon', ws: WS, akid: AKID, tenant_value: 'acme', allowed_filters: [] },
        60,
        loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: SIGNING }),
        { nowMs: Date.now() - 300_000 },
      )
    ).token;

  it('expired_token carries ACAO when the origin is allowed, so the SDK can read it', async () => {
    const res = await getDash(await expired());
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('expired_token');
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
  it('and no ACAO when the origin is not allowed or the key is gone', async () => {
    for (const status of ['origin_not_allowed', 'key_revoked', 'not_found']) {
      authz = { status };
      const res = await getDash(await expired());
      expect(res.status).toBe(401);
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
    }
  });
  it('an expired token with a forged signature is plain invalid_token with no database work', async () => {
    const t = await expired();
    const bad = `${t.split('.').slice(0, 2).join('.')}.${Buffer.from('q'.repeat(32)).toString('base64url')}`;
    const res = await getDash(bad);
    expect((await res.json()).error.code).toBe('invalid_token');
    expect(fake.calls).toHaveLength(0);
  });
});

// These PoCs send thousands of signed-token requests. ~1 s alone, but CPU-bound: with the whole monorepo suite
// running in parallel they took over 60 s. Keep the hit counts (they are the attack) and allow headroom instead.
const POC_TIMEOUT_MS = 240_000;

describe('shared bucket isolation (reviewer PoC)', () => {
  it('3000 hits from a disallowed origin with ONE token do not 429 another tenant on the same key', async () => {
    authz = { status: 'ok' };
    h.db = makeFakeDb((c) => {
      if (c.table === 'noesis_embed_authorize') {
        const origin = (c.values as { p_origin: string }).p_origin;
        return { data: [{ status: origin === ORIGIN ? 'ok' : 'origin_not_allowed', published_spec: spec, published_version: 4 }] };
      }
      return replies(c);
    }).db;
    setLimitStore(createMemoryStore(() => 1_000_000));
    const attacker = await token({ tenant_value: 'evil-tenant' });
    for (let i = 0; i < 3000; i += 1) {
      expect((await getDash(attacker, DASHBOARD, 'https://evil.example')).status).toBe(403);
    }
    const victim = await getDash(await token({ tenant_value: 'victim-tenant' }));
    expect(victim.status).toBe(200);
  }, POC_TIMEOUT_MS);

  it('a tenant over its own limit is denied without exhausting other tenants', { timeout: POC_TIMEOUT_MS }, async () => {
    h.db = makeFakeDb(replies).db;
    setLimitStore(createMemoryStore(() => 2_000_000));
    let last = 200;
    for (let i = 0; i < 1300; i += 1) last = (await getDash(await token({ tenant_value: 'noisy' }))).status;
    expect(last).toBe(429);
    expect((await getDash(await token({ tenant_value: 'calm' }))).status).toBe(200);
  });
});

describe('GET /embed/dashboards/:id', () => {
  it('returns the public shape with CORS for the authorized origin and no query internals', async () => {
    const res = await getDash(await token());
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(res.headers.get('vary')).toContain('Origin');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const body = await res.json();
    expect(body).toMatchObject({ id: DASHBOARD, publishedVersion: 4, prefetched: {} });
    expect(body.filters).toEqual([{ id: FILTER, label: 'Region', control: 'select' }]);
    const text = JSON.stringify(body);
    expect(text).not.toContain(DATASET);
    expect(text).not.toContain('datasetId');
    expect(text).not.toContain('tenant_id');
    expect(text).not.toContain('acme');
  });

  it('shows fixed filters read-only and hides filters the token does not allow', async () => {
    const res = await getDash(await token({ allowed_filters: [], fixed_filters: { [FILTER]: 'West' } }));
    expect((await res.json()).filters).toEqual([{ id: FILTER, label: 'Region', control: 'select', fixedValue: 'West' }]);
    const hidden = await getDash(await token({ allowed_filters: [] }));
    expect((await hidden.json()).filters).toEqual([]);
  });

  it('adds a grain hint derived from the published chart (no field names)', async () => {
    const chart = rowToChart(chartRow({ query_spec: { datasetId: DATASET, dimensions: [{ field: 'order_date', grain: 'month' }], measures: ['orders'], filters: [], sort: [], limit: 50 }, chart_type: 'line' }));
    spec.charts = [chart];
    try {
      const body = await (await getDash(await token())).json();
      expect(body.charts[0].grain).toBe('month');
      expect(JSON.stringify(body.charts[0])).not.toContain('order_date');
    } finally {
      spec.charts = [rowToChart(chartRow())];
    }
  });

  it('prefetches cache hits in a single in() lookup, and leaves misses out', async () => {
    const cached = { columns: [{ key: 'region', label: 'Region', role: 'dimension', type: 'string' }, { key: 'orders', label: 'Orders', role: 'measure', type: 'measure' }], rows: [['West', 5]], rowCount: 1, truncated: false };
    fake = makeFakeDb((c) =>
      c.table === 'noesis_query_cache'
        ? { data: [{ cache_key: 'ignored', result: cached }] }
        : replies(c),
    );
    h.db = fake.db;
    const body = await (await getDash(await token())).json();
    const cacheCalls = fake.calls.filter((c) => c.table === 'noesis_query_cache');
    expect(cacheCalls).toHaveLength(1);
    expect(cacheCalls[0]?.filters.some(([k]) => k === 'in:cache_key')).toBe(true);
    // The returned key is not one we computed, so nothing is attributed to a chart.
    expect(body.prefetched).toEqual({});
  });
});

describe('POST /embed/query', () => {
  it('runs a published chart with the tenant from the token only', async () => {
    const res = await postQ(await token(), { kind: 'chart', chartId: CHART });
    expect(res.status).toBe(200);
    expect((await res.json()).rowCount).toBe(1);
    const q = execute.mock.calls[0]![0] as { sql: string; parameters: unknown[] };
    expect(q.parameters.slice(0, 2)).toEqual(['acme', 'acme']);
    expect(q.sql).not.toContain('acme');
  });

  it.each([
    ['query', { query: { datasetId: DATASET, measures: ['orders'] } }],
    ['tenant', { tenant: 'globex' }],
    ['datasetId', { datasetId: DATASET }],
    ['tenantId', { tenantId: 'globex' }],
  ])('rejects a client-sent %s key (strict) before any query', async (_k, extra) => {
    const res = await postQ(await token(), { kind: 'chart', chartId: CHART, ...extra });
    expect(res.status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects unknown kinds, bad JSON and a wrong content type', async () => {
    expect((await postQ(await token(), { kind: 'raw' })).status).toBe(400);
    const bad = await POST_Q(
      new Request('https://noesis.test/api/v1/embed/query', { method: 'POST', headers: headers(await token()), body: '{' }),
    );
    expect(bad.status).toBe(400);
    const ct = await POST_Q(
      new Request('https://noesis.test/api/v1/embed/query', {
        method: 'POST',
        headers: { ...headers(await token()), 'content-type': 'text/plain' },
        body: '{}',
      }),
    );
    expect(ct.status).toBe(415);
  });

  it('a chart that is not in the published spec is 404', async () => {
    const res = await postQ(await token(), { kind: 'chart', chartId: '88888888-8888-4888-8888-888888888888' });
    expect(res.status).toBe(404);
  });

  it('a filter the token does not allow is 400', async () => {
    const res = await postQ(await token({ allowed_filters: [] }), { kind: 'chart', chartId: CHART, filterValues: { [FILTER]: 'East' } });
    expect(res.status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('fixed filters win over client values and cannot be sent by the client', async () => {
    const t = await token({ allowed_filters: [], fixed_filters: { [FILTER]: 'West' } });
    expect((await postQ(t, { kind: 'chart', chartId: CHART, filterValues: { [FILTER]: 'East' } })).status).toBe(400);
    expect((await postQ(t, { kind: 'chart', chartId: CHART })).status).toBe(200);
    const params = (execute.mock.calls[0]![0] as { parameters: unknown[] }).parameters;
    expect(params).toContain('West');
    expect(params).not.toContain('East');
  });

  it('a client value for an allowed filter is applied as a bound parameter', async () => {
    await postQ(await token(), { kind: 'chart', chartId: CHART, filterValues: { [FILTER]: "x' or 1=1" } });
    const q = execute.mock.calls[0]![0] as { sql: string; parameters: unknown[] };
    expect(q.parameters).toContain("x' or 1=1");
    expect(q.sql).not.toContain('1=1');
  });

  it('filter_options builds a server-side spec scoped to the tenant', async () => {
    const res = await postQ(await token(), { kind: 'filter_options', filterId: FILTER });
    expect(res.status).toBe(200);
    const q = execute.mock.calls[0]![0] as { sql: string; parameters: unknown[] };
    expect(q.parameters.slice(0, 2)).toEqual(['acme', 'acme']);
    expect(q.sql).toContain('"region"');
    expect(q.parameters).toContain(201);
  });

  it('filter_options for a filter the token does not allow is 400', async () => {
    const res = await postQ(await token({ allowed_filters: [] }), { kind: 'filter_options', filterId: FILTER });
    expect(res.status).toBe(400);
  });

  it('engine failures map to a code only: no details, no driver text', async () => {
    execute.mockRejectedValue(new Error('relation "secret_table" does not exist'));
    const res = await postQ(await token(), { kind: 'chart', chartId: CHART });
    const body = await res.json();
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(JSON.stringify(body)).not.toContain('secret_table');
    expect(body.error.details).toBeUndefined();
  });

  it('logs hashes and counts, never the tenant value', async () => {
    await postQ(await token(), { kind: 'chart', chartId: CHART });
    const logged = JSON.stringify([...vi.mocked(console.info).mock.calls, ...vi.mocked(console.error).mock.calls]);
    expect(logged).not.toContain('acme');
  });
});

describe('per-key bucket is a high ceiling, not a multi-tenant throttle', () => {
  const limits = (keyCeilingHits: number) => {
    // A store where only the key bucket (limit 30000) is pre-loaded with hits.
    const counts = new Map<string, number>();
    return {
      hit: async (keys: string[], lim: number[]) => {
        const n = (counts.get(keys[0]!) ?? (lim[0] === 30000 ? keyCeilingHits : 0)) + 1;
        counts.set(keys[0]!, n);
        return { allowed: n <= lim[0]!, retryAfterS: 5 };
      },
    };
  };
  it('three tenants at their own 1200/min limit are never 429 from the key bucket (3600 > old 3000)', async () => {
    setLimitStore(createMemoryStore(() => 3_000_000));
    h.db = makeFakeDb(replies).db;
    for (const t of ['a', 'b', 'c']) {
      for (let i = 0; i < 1200; i += 1) {
        expect((await getDash(await token({ tenant_value: t }))).status).toBe(200);
      }
    }
  }, 120_000);
  it('above the 30000 ceiling the key bucket denies, with Retry-After', async () => {
    setLimitStore(limits(30000));
    const res = await getDash(await token());
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('5');
  });
});
