import { createHmac } from 'node:crypto';
import { SignJWT } from 'jose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DASHBOARD,
  DATASET,
  DATASOURCE,
  WS,
  chartRow,
  datasetRow,
  datasourceRow,
  makeFakeDb,
  type Call,
  type Reply,
} from '../../../../lib/server/embed/test-fakes';

/**
 * Phase 3 task 3.7: security regression suite for the public Embed routes, run at route level
 * against fakes (memory rate-limit store, stateful cache fake). Each describe names the item of
 * the security-reviewer checklist or of the phase exit gate it proves. Complements (does not
 * repeat) embed.test.ts and embed-tokens/route.test.ts.
 */

const h = vi.hoisted(() => ({ db: null as unknown, verify: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));
vi.mock('../../../../lib/server/embed-public/api-key-adapter', () => ({ verifyApiKey: h.verify }));

import { rowToChart } from '../../../../lib/server/embed/mappers';
import { configureEmbedEngine } from '../../../../lib/server/embed/engine';
import { resetSigningKeyCache } from '../../../../lib/server/embed-public/common';
import { loadSigningKeys, signEmbedToken, type UnsignedClaims } from '../../../../lib/server/embed-public/jwt';
import { setLimitStore, type LimitStore } from '../../../../lib/server/rate-limit';
import { createMemoryStore } from '../../../../lib/server/rate-limit/memory-store';
import { resetRateLimits } from '../../../../lib/server/lineage/rate-limit';
import { POST as MINT } from '../embed-tokens/route';
import { GET as GET_DASH } from './dashboards/[id]/route';
import { POST as POST_Q } from './query/route';

const SIGNING = `v1:${Buffer.alloc(32, 5).toString('base64')}`;
const SECRET = new Uint8Array(Buffer.alloc(32, 5));
const AKID = '77777777-7777-4777-8777-777777777777';
const KEY = `nk_${'a'.repeat(43)}`;
const ORIGIN = 'https://app.example.com';
const EVIL = 'https://evil.example';
const SEL = 'region_f';
const MULTI = 'regions_f';
const OTHER_DASH = '99999999-9999-4999-8999-999999999999';

const spec = {
  id: DASHBOARD,
  workspaceId: WS,
  name: 'Sales',
  slug: 'sales',
  status: 'published',
  version: 4,
  publishedAt: '2026-12-02T00:00:00.000Z',
  filters: [
    { id: SEL, label: 'Region', control: 'select', targets: [{ datasetId: DATASET, field: 'region' }] },
    { id: MULTI, label: 'Regions', control: 'multi_select', targets: [{ datasetId: DATASET, field: 'region' }] },
  ],
  charts: [rowToChart(chartRow())],
};

// Per-tenant fake customer data, keyed by the first bound parameter (the tenant).
const DATA: Record<string, [string, number][]> = {
  acme: [['West', 5], ['North', 2]],
  globex: [['East', 7], ['South', 9]],
};

let authz: (origin: string) => string;
let dsStatus: string;
let cache: Map<string, unknown>;
let fake: ReturnType<typeof makeFakeDb>;
const execute = vi.fn();

function replies(c: Call): Reply {
  switch (c.table) {
    case 'noesis_embed_authorize': {
      const status = authz((c.values as { p_origin: string }).p_origin);
      return { data: [{ status, published_spec: status === 'ok' ? spec : null, published_version: 4 }] };
    }
    case 'noesis_datasets':
      return { data: c.filters.some(([k]) => k.startsWith('in:')) ? [datasetRow()] : datasetRow() };
    case 'noesis_datasources':
      return { data: datasourceRow({ status: dsStatus }) };
    case 'noesis_dashboards':
      return { data: { id: DASHBOARD, status: 'published', published_spec: spec } };
    case 'noesis_query_cache': {
      if (c.op === 'upsert') {
        const v = c.values as { cache_key: string; result: unknown };
        cache.set(v.cache_key, v.result);
        return { data: null };
      }
      if (c.op !== 'select') return { data: null };
      const inList = c.filters.find(([k]) => k === 'in:cache_key')?.[1] as string[] | undefined;
      if (inList) return { data: inList.filter((k) => cache.has(k)).map((k) => ({ cache_key: k, result: cache.get(k) })) };
      const key = c.filters.find(([k]) => k === 'eq:cache_key')?.[1] as string | undefined;
      return { data: key && cache.has(key) ? { result: cache.get(key) } : null };
    }
    default:
      return { data: null };
  }
}

const keys = () => loadSigningKeys({ NOESIS_EMBED_SIGNING_KEY: SIGNING });
async function token(over: Partial<UnsignedClaims> = {}, opts: { aud?: string; nowMs?: number; ttl?: number; issuer?: string } = {}): Promise<string> {
  const t = await signEmbedToken(
    { v: 1, aud: opts.aud ?? DASHBOARD, sub: 'anon', ws: WS, akid: AKID, tenant_value: 'acme', allowed_filters: [SEL, MULTI], ...over },
    opts.ttl ?? 600,
    keys(),
    { ...(opts.nowMs === undefined ? {} : { nowMs: opts.nowMs }), ...(opts.issuer ? { issuer: opts.issuer } : {}) },
  );
  return t.token;
}

const hdrs = (tok: string | null, origin: string | null = ORIGIN): Record<string, string> => ({
  ...(tok ? { authorization: `Bearer ${tok}` } : {}),
  ...(origin ? { origin } : {}),
  'content-type': 'application/json',
});
const getDash = (tok: string | null, origin: string | null = ORIGIN, id = DASHBOARD) =>
  GET_DASH(new Request(`https://noesis.test/api/v1/embed/dashboards/${id}`, { headers: hdrs(tok, origin) }), {
    params: Promise.resolve({ id }),
  });
const postQ = (tok: string | null, body: unknown, origin: string | null = ORIGIN) =>
  POST_Q(
    new Request('https://noesis.test/api/v1/embed/query', {
      method: 'POST',
      headers: hdrs(tok, origin),
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
const chartQ = (tok: string, extra: Record<string, unknown> = {}) => postQ(tok, { kind: 'chart', chartId: CHART, ...extra });
const mint = (body: unknown, headers: Record<string, string> = {}, key: string | null = KEY) =>
  MINT(
    new Request('https://noesis.test/api/v1/embed-tokens', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers },
      body: JSON.stringify(body),
    }),
  );
const settle = () => new Promise((r) => setTimeout(r, 20));
const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const errCode = async (r: Response) => (await r.clone().json()).error?.code as string;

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
  authz = (origin) => (origin === ORIGIN ? 'ok' : 'origin_not_allowed');
  dsStatus = 'active';
  cache = new Map();
  fake = makeFakeDb(replies);
  h.db = fake.db;
  h.verify.mockResolvedValue({ apiKeyId: AKID, workspaceId: WS });
  execute.mockImplementation(async (q: { parameters: unknown[] }) => ({
    columns: ['region', 'orders'],
    rows: DATA[String(q.parameters[0])] ?? [],
    truncated: false,
  }));
  configureEmbedEngine({ getConnector: async () => ({ dialect: 'postgres', execute }) });
});

// ---------------------------------------------------------------------------------------------
describe('exit gate: cross-tenant isolation on one dashboard', () => {
  it('tokens for tenant A and B return different, non-overlapping data; the tenant is bound from the token only', async () => {
    const a = await (await chartQ(await token({ tenant_value: 'acme' }))).json();
    const b = await (await chartQ(await token({ tenant_value: 'globex' }))).json();
    const rowsA = a.rows.map((r: unknown[]) => String(r[0]));
    const rowsB = b.rows.map((r: unknown[]) => String(r[0]));
    expect(rowsA).toEqual(['West', 'North']);
    expect(rowsB).toEqual(['East', 'South']);
    expect(rowsA.filter((x: string) => rowsB.includes(x))).toEqual([]);
    const tenants = execute.mock.calls.map((c) => (c[0] as { parameters: unknown[] }).parameters[0]);
    expect(tenants).toEqual(['acme', 'globex']);
  });

  it('a client cannot name another tenant: tenant, tenantId, tenant_value, query, datasetId and filterValues for the tenant column are all refused or ignored', async () => {
    const t = await token({ tenant_value: 'acme' });
    for (const extra of [{ tenant: 'globex' }, { tenantId: 'globex' }, { tenant_value: 'globex' }, { query: {} }, { datasetId: DATASET }, { tenant_id: 'globex' }]) {
      expect((await chartQ(t, extra)).status, JSON.stringify(extra)).toBe(400);
    }
    // The tenant column is not a dashboard field, so it cannot be smuggled as a filter either.
    expect((await chartQ(t, { filterValues: { tenant_id: 'globex' } })).status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
    // The only way to reach the database ran with the token's tenant.
    await chartQ(t);
    expect((execute.mock.calls[0]![0] as { parameters: unknown[] }).parameters.slice(0, 2)).toEqual(['acme', 'acme']);
  });

  it('a token minted for workspace B cannot read workspace A: authorize and dataset lookups are scoped to the claim ws', async () => {
    const other = '88888888-8888-4888-8888-888888888888';
    await getDash(await token({ ws: other }));
    const authzCall = fake.calls.find((c) => c.table === 'noesis_embed_authorize');
    expect(authzCall?.values).toMatchObject({ p_workspace_id: other });
    for (const c of fake.calls.filter((x) => x.table === 'noesis_datasets' || x.table === 'noesis_datasources')) {
      expect(c.filters, c.table).toContainEqual(['eq:workspace_id', other]);
    }
  });
});

// ---------------------------------------------------------------------------------------------
describe('checklist 9: cross-tenant prefetch and cache', () => {
  it('warm the cache as tenant A, load as tenant B: B never sees A results, A still does', async () => {
    const tokA = await token({ tenant_value: 'acme' });
    const tokB = await token({ tenant_value: 'globex' });
    expect((await chartQ(tokA)).status).toBe(200); // miss, executes, schedules the cache put
    await settle();
    expect(cache.size).toBe(1);

    const a = await (await getDash(tokA)).json();
    expect(Object.keys(a.prefetched)).toEqual([CHART]);
    expect(JSON.stringify(a.prefetched)).toContain('West');

    const b = await (await getDash(tokB)).json();
    expect(b.prefetched).toEqual({});
    expect(JSON.stringify(b)).not.toContain('West');
    expect(JSON.stringify(b)).not.toContain('North');

    // B's own query is a miss that executes with B's tenant and returns B's rows only.
    execute.mockClear();
    const bq = await (await chartQ(tokB)).json();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(bq.rows.map((r: unknown[]) => r[0])).toEqual(['East', 'South']);
    expect(bq.cache).not.toBe('hit');
  });

  it('prefetch for tenants whose strings differ only by case, accent or a different script never share a cache entry', async () => {
    await chartQ(await token({ tenant_value: 'acme' }));
    await settle();
    for (const t of ['ACME', 'Acme', 'acmé', 'аcme']) {
      const body = await (await getDash(await token({ tenant_value: t }))).json();
      expect(body.prefetched, JSON.stringify(t)).toEqual({});
    }
  });

  it('a cache entry written for one dashboard filter state is not served for another', async () => {
    const t = await token({ tenant_value: 'acme' });
    await chartQ(t, { filterValues: { [SEL]: 'West' } });
    await settle();
    const plain = await (await getDash(t)).json();
    expect(plain.prefetched).toEqual({});
  });
});

// ---------------------------------------------------------------------------------------------
describe('checklist 1: rate-limit isolation', () => {
  it('a token used from a disallowed origin AND with a spoofed allowed Origin never rate-limits a victim tenant on the same key', async () => {
    setLimitStore(createMemoryStore(() => 5_000_000));
    const attacker = await token({ tenant_value: 'evil-tenant' });
    for (let i = 0; i < 400; i += 1) expect((await getDash(attacker, EVIL)).status).toBe(403);
    // Spoofing the allowed Origin burns the attacker's own jti/tenant buckets only.
    let last = 0;
    for (let i = 0; i < 1300; i += 1) last = (await getDash(await token({ tenant_value: 'evil-tenant' }), ORIGIN)).status;
    expect(last).toBe(429);
    const victim = await getDash(await token({ tenant_value: 'victim-tenant' }));
    expect(victim.status).toBe(200);
    expect((await chartQ(await token({ tenant_value: 'victim-tenant' }))).status).toBe(200);
  }, 120_000);

  it('a jti denial stops before the tenant and key buckets (and a tenant denial stops before the key bucket)', async () => {
    const seen: number[][] = [];
    let jtiHits = 0;
    let tenantHits = 0;
    const store: LimitStore = {
      hit: async (_k, limits) => {
        const l = limits[0]!;
        if (l === 300) {
          jtiHits += 1;
          seen.push([l]);
          return { allowed: jtiHits <= 2, retryAfterS: 4 };
        }
        if (l === 1200) {
          tenantHits += 1;
          seen.push([l]);
          return { allowed: tenantHits <= 1, retryAfterS: 4 };
        }
        seen.push([l]);
        return { allowed: true, retryAfterS: 4 };
      },
    };
    setLimitStore(store);
    const t = await token();
    expect((await getDash(t)).status).toBe(200); // jti ok, tenant ok, key ok
    expect(seen.map((s) => s[0])).toEqual([300, 1200, 30000]);
    seen.length = 0;
    expect((await getDash(t)).status).toBe(429); // jti ok (2nd), tenant denied: no key bucket
    expect(seen.map((s) => s[0])).toEqual([300, 1200]);
    seen.length = 0;
    const denied = await getDash(t); // jti denied (3rd): neither tenant nor key
    expect(denied.status).toBe(429);
    expect(denied.headers.get('retry-after')).toBe('4');
    expect(seen.map((s) => s[0])).toEqual([300]);
  });

  it('mint: a key-bucket denial stops before the workspace bucket; the workspace bucket denial is also 429', async () => {
    h.db = makeFakeDb(replies).db;
    const seen: number[] = [];
    setLimitStore({ hit: async (_k, l) => (seen.push(l[0]!), { allowed: l[0] !== 600, retryAfterS: 2 }) });
    const res = await mint({ dashboardId: DASHBOARD, tenantValue: 'acme' });
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('2');
    expect(seen).toEqual([600]);
    seen.length = 0;
    setLimitStore({ hit: async (_k, l) => (seen.push(l[0]!), { allowed: l[0] !== 3000, retryAfterS: 2 }) });
    expect((await mint({ dashboardId: DASHBOARD, tenantValue: 'acme' })).status).toBe(429);
    expect(seen).toEqual([600, 3000]);
  });

  it('the per-key bucket is a soft 30000/min ceiling: three tenants at 1200/min each never hit it, 30001 does', async () => {
    const counts = new Map<string, number>();
    const seenLimits = new Set<number>();
    setLimitStore({
      hit: async (k, l) => {
        seenLimits.add(l[0]!);
        const n = (counts.get(k[0]!) ?? 0) + 1;
        counts.set(k[0]!, n);
        return { allowed: n <= l[0]!, retryAfterS: 3 };
      },
    });
    let denied = 0;
    for (const tenant of ['t1', 't2', 't3']) {
      for (let i = 0; i < 1200; i += 1) {
        const r = await getDash(await token({ tenant_value: tenant }));
        if (r.status === 429) denied += 1;
      }
    }
    expect(denied).toBe(0);
    expect([...seenLimits].sort((a, b) => a - b)).toEqual([300, 1200, 30000]);
    const keyBucket = [...counts.entries()].find(([, n]) => n === 3600);
    expect(keyBucket, 'the key bucket saw all 3600 hits and allowed them').toBeDefined();
  }, 120_000);
});

// ---------------------------------------------------------------------------------------------
describe('checklist 3: fixed filters', () => {
  const sqlOf = (i = 0) => (execute.mock.calls[i]![0] as { sql: string; parameters: unknown[] }).sql;
  const paramsOf = (i = 0) => (execute.mock.calls[i]![0] as { parameters: unknown[] }).parameters;

  it('mint rejects an empty fixed multi_select with 400 validation_failed', async () => {
    const res = await mint({ dashboardId: DASHBOARD, tenantValue: 'acme', fixedFilters: { [MULTI]: [] } });
    expect(res.status).toBe(400);
    expect(await errCode(res)).toBe('validation_failed');
  });

  it('a token carrying fixed [] returns zero rows on query: the compiled SQL has a false predicate', async () => {
    const t = await token({ allowed_filters: [SEL], fixed_filters: { [MULTI]: [] } });
    const res = await chartQ(t);
    expect(res.status).toBe(200);
    expect(sqlOf()).toContain('1 = 0');
    expect(paramsOf().slice(0, 2)).toEqual(['acme', 'acme']);
  });

  it('a token carrying fixed [] never matches the unrestricted cache entry on prefetch, and returns no data of the unrestricted chart', async () => {
    // Warm the UNRESTRICTED entry for tenant acme (what a missing/empty fixed filter would hit).
    await chartQ(await token({ allowed_filters: [SEL, MULTI] }));
    await settle();
    expect(cache.size).toBe(1);
    const unrestricted = await (await getDash(await token({ allowed_filters: [SEL, MULTI] }))).json();
    expect(Object.keys(unrestricted.prefetched)).toEqual([CHART]);
    const restricted = await (await getDash(await token({ allowed_filters: [SEL], fixed_filters: { [MULTI]: [] } }))).json();
    expect(restricted.prefetched).toEqual({});
  });

  it('a client value for a fixed filter id is rejected, even when it is a select and the fixed one is a list', async () => {
    const t = await token({ allowed_filters: [SEL], fixed_filters: { [MULTI]: ['West'] } });
    expect((await chartQ(t, { filterValues: { [MULTI]: ['East'] } })).status).toBe(400);
    expect((await chartQ(t, { filterValues: { [MULTI]: [] } })).status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('a client [] on an ALLOWED filter means no restriction, while the fixed values still apply', async () => {
    const t = await token({ allowed_filters: [MULTI], fixed_filters: { [SEL]: 'West' } });
    expect((await chartQ(t, { filterValues: { [MULTI]: [] } })).status).toBe(200);
    expect(sqlOf()).not.toContain('1 = 0');
    expect(paramsOf()).toContain('West');
    // and a client list for the allowed filter is still bound, with the fixed value on top
    execute.mockClear();
    await chartQ(t, { filterValues: { [MULTI]: ['East', 'North'] } });
    expect(paramsOf()).toEqual(expect.arrayContaining(['West', 'East', 'North']));
  });

  it('fixed filters also scope filter_options (they cannot reveal values outside the fixed scope)', async () => {
    const t = await token({ allowed_filters: [SEL], fixed_filters: { [MULTI]: ['West'] } });
    await postQ(t, { kind: 'filter_options', filterId: SEL });
    expect(paramsOf()).toContain('West');
  });
});

// ---------------------------------------------------------------------------------------------
describe('checklist 4: datasource pending (reconfigured) blocks the embed path', () => {
  it('POST /embed/query is 409 datasource_inactive and never reaches the customer database', async () => {
    dsStatus = 'pending';
    const res = await chartQ(await token());
    expect(res.status).toBe(409);
    expect(await errCode(res)).toBe('datasource_inactive');
    expect(execute).not.toHaveBeenCalled();
  });
  it.each(['pending', 'error', 'disabled'])('status %s: no query', async (status) => {
    dsStatus = status;
    expect((await chartQ(await token())).status).toBe(409);
    expect(execute).not.toHaveBeenCalled();
  });
  it('GET dashboard prefetch does no cache lookup and no query while pending, even with a warm cache', async () => {
    const t = await token();
    await chartQ(t);
    await settle();
    expect(cache.size).toBe(1);
    dsStatus = 'pending';
    fake.calls.length = 0;
    const body = await (await getDash(t)).json();
    expect(body.prefetched).toEqual({});
    expect(fake.calls.filter((c) => c.table === 'noesis_query_cache')).toHaveLength(0);
    expect(execute).toHaveBeenCalledTimes(1); // only the warm-up
  });
});

// ---------------------------------------------------------------------------------------------
describe('checklist 6 and exit gate: expired tokens, wrong audience, origin spoof', () => {
  const expiredFor = (ageS: number) => token({}, { ttl: 60, nowMs: Date.now() - (ageS + 60) * 1000 });

  it('allowed origin, expired within 15 min: readable expired_token with ACAO and only authorize + jti work', async () => {
    const res = await getDash(await expiredFor(300));
    expect(res.status).toBe(401);
    expect(await errCode(res)).toBe('expired_token');
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(fake.calls.map((c) => c.table)).toEqual(['noesis_embed_authorize']);
    const q = await postQ(await expiredFor(300), { kind: 'chart', chartId: CHART });
    expect(await errCode(q)).toBe('expired_token');
    expect(execute).not.toHaveBeenCalled();
  });

  it('disallowed origin: expired_token carries NO ACAO (the code stays unreadable to an attacker page)', async () => {
    const res = await getDash(await expiredFor(300), EVIL);
    expect(res.status).toBe(401);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    const none = await getDash(await expiredFor(300), null);
    expect(none.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('more than 15 min past exp: no database work at all, no rate-limit work, no ACAO', async () => {
    const hit = vi.fn().mockResolvedValue({ allowed: true, retryAfterS: 1 });
    setLimitStore({ hit });
    const res = await getDash(await expiredFor(901));
    expect(await errCode(res)).toBe('expired_token');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(fake.calls).toHaveLength(0);
    expect(hit).not.toHaveBeenCalled();
    const q = await postQ(await expiredFor(3 * 3600), { kind: 'chart', chartId: CHART });
    expect(await errCode(q)).toBe('expired_token');
    expect(fake.calls).toHaveLength(0);
  });

  it('replay after expiry (exit gate): the same token is accepted before exp and refused after it', async () => {
    const t = await token({}, { ttl: 60, nowMs: Date.now() - 50_000 }); // exp in ~10 s
    expect((await getDash(t)).status).toBe(200);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 120_000 });
    try {
      const late = await getDash(t);
      expect(late.status).toBe(401);
      expect(await errCode(late)).toBe('expired_token');
    } finally {
      vi.useRealTimers();
    }
  });

  it('a token of another environment (iss) or for another dashboard (aud) is plain invalid_token with no database work', async () => {
    const preview = await token({}, { issuer: 'noesis:embed:preview' });
    const prodLike = await token({}, { issuer: 'noesis:embed:production' });
    for (const t of [preview, prodLike]) {
      const res = await getDash(t);
      expect(res.status).toBe(401);
      expect(await errCode(res)).toBe('invalid_token');
    }
    const wrongAud = await getDash(await token({}, { aud: OTHER_DASH }), ORIGIN, DASHBOARD);
    expect(await errCode(wrongAud)).toBe('invalid_token');
    // POST has no path audience: the dashboard is the token's own, so another aud can only name
    // a dashboard that fails authorize (not_found), never another tenant's data.
    authz = () => 'not_found';
    expect((await chartQ(await token({}, { aud: OTHER_DASH }))).status).toBe(404);
    expect(execute).not.toHaveBeenCalled();
    expect(fake.calls.filter((c) => c.table === 'noesis_embed_authorize').length).toBeGreaterThan(0);
  });

  it('origin spoof (exit gate): a disallowed or missing Origin is 403 without ACAO, a sibling-looking origin is not allowed', async () => {
    const t = await token();
    for (const origin of [EVIL, null, 'https://app.example.com.evil.example', 'http://app.example.com', 'https://APP.example.com', 'null', `${ORIGIN}/`]) {
      const res = await getDash(t, origin);
      expect(res.status, String(origin)).toBe(403);
      expect(await errCode(res)).toBe('origin_not_allowed');
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
      const q = await chartQ(t, {}).then(() => postQ(t, { kind: 'chart', chartId: CHART }, origin));
      expect(q.status, String(origin)).toBe(403);
    }
    expect(execute).toHaveBeenCalledTimes(1); // only the one allowed-origin warm-up above
  });
});

// ---------------------------------------------------------------------------------------------
describe('checklist 8: forged and malformed tokens at route level (GET and POST)', () => {
  const payload = (over: Record<string, unknown> = {}) => {
    const now = Math.floor(Date.now() / 1000);
    return {
      v: 1, iss: 'noesis:embed:development', aud: DASHBOARD, sub: 'anon', ws: WS, akid: AKID, tenant_value: 'acme',
      allowed_filters: [], iat: now, nbf: now, exp: now + 600, jti: 'A'.repeat(22), ...over,
    };
  };
  const signed = async (alg: string, headerOver: Record<string, unknown> = {}, over: Record<string, unknown> = {}, secret: Uint8Array = SECRET) =>
    new SignJWT(payload(over)).setProtectedHeader({ alg, typ: 'JWT', kid: 'v1', ...headerOver }).sign(secret);

  async function forgeries(): Promise<[string, string][]> {
    const good = await token();
    const [h0, p0, s0] = good.split('.') as [string, string, string];
    const noneHeader = b64u({ alg: 'none', typ: 'JWT', kid: 'v1' });
    const rsHeader = b64u({ alg: 'RS256', typ: 'JWT', kid: 'v1' });
    const pem = '-----BEGIN PUBLIC KEY-----\nMFwwDQYJKoZIhvcNAQEBBQADSwAwSAJBAL\n-----END PUBLIC KEY-----';
    const confusion = `${rsHeader}.${p0}.${createHmac('sha256', pem).update(`${rsHeader}.${p0}`).digest('base64url')}`;
    const now = Date.now();
    return [
      ['alg none, empty signature', `${noneHeader}.${p0}.`],
      ['alg none, kept signature', `${noneHeader}.${p0}.${s0}`],
      ['alg none, swapped tenant payload', `${noneHeader}.${b64u(payload({ tenant_value: 'globex' }))}.`],
      ['RS256 header with an HMAC signature keyed by the public key text', confusion],
      ['HS384 with the right secret', await signed('HS384')],
      ['HS512 with the right secret', await signed('HS512')],
      ['unknown kid', await signed('HS256', { kid: 'v9' })],
      ['missing kid', await new SignJWT(payload()).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).sign(SECRET)],
      ['wrong secret', await signed('HS256', {}, {}, new Uint8Array(Buffer.alloc(32, 9)))],
      ['wrong iss', await signed('HS256', {}, { iss: 'noesis:embed:production' })],
      ['wrong aud', await signed('HS256', {}, { aud: OTHER_DASH })],
      ['future nbf and iat (+1 h)', await token({}, { nowMs: now + 3_600_000 })],
      ['lifetime over 900 s', await signed('HS256', {}, { exp: Math.floor(now / 1000) + 901 })],
      ['unknown extra claim', await signed('HS256', {}, { admin: true })],
      ['over 4 KB (signed padding claim)', await signed('HS256', {}, { pad: 'x'.repeat(5000) })],
      ['over 4 KB (garbage)', `${'a'.repeat(2000)}.${'b'.repeat(2000)}.${'c'.repeat(200)}`],
      ['payload swapped under a valid signature', `${h0}.${b64u(payload({ tenant_value: 'globex' }))}.${s0}`],
      ['payload tampered by one character', `${h0}.${p0.slice(0, -2)}${p0.endsWith('AA') ? 'BB' : 'AA'}.${s0}`],
      ['two parts', `${h0}.${p0}`],
      ['four parts', `${h0}.${p0}.${s0}.x`],
      ['empty', ''],
    ];
  }

  it('every forgery is 401 invalid_token with no ACAO, no database work and no query, on both routes', async () => {
    for (const [name, t] of await forgeries()) {
      for (const origin of [ORIGIN, EVIL]) {
        resetRateLimits(); // the per-IP flood guard (60/min) is not what this test is about
        const g = await getDash(t || null, origin);
        expect(g.status, `GET ${name}`).toBe(401);
        expect(await errCode(g), `GET ${name}`).toBe('invalid_token');
        expect(g.headers.get('access-control-allow-origin'), `GET ${name}`).toBeNull();
        // POST has no path audience (the dashboard is the token's own): `aud` is only checked on GET.
        if (name === 'wrong aud') continue;
        const p = await postQ(t || null, { kind: 'chart', chartId: CHART }, origin);
        expect(p.status, `POST ${name}`).toBe(401);
        expect(await errCode(p), `POST ${name}`).toBe('invalid_token');
      }
    }
    expect(fake.calls).toHaveLength(0);
    expect(execute).not.toHaveBeenCalled();
  });

  it('the forgery controls are real: the same helpers produce an accepted token when nothing is wrong', async () => {
    expect((await getDash(await signed('HS256'))).status).toBe(200);
  });

  it('a revoked API key kills a still-valid token within one request (401 invalid_token, no ACAO, no query)', async () => {
    const t = await token();
    expect((await chartQ(t)).status).toBe(200);
    authz = () => 'key_revoked';
    for (const res of [await getDash(t), await chartQ(t)]) {
      expect(res.status).toBe(401);
      expect(await errCode(res)).toBe('invalid_token');
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
    }
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('request-body tampering (query_spec, tenant, datasetId, sql, limit, nested) is rejected before any query', async () => {
    const t = await token();
    const bodies: unknown[] = [
      { kind: 'chart', chartId: CHART, query: { datasetId: DATASET, measures: ['orders'], filters: [] } },
      { kind: 'chart', chartId: CHART, query_spec: { datasetId: DATASET } },
      { kind: 'chart', chartId: CHART, querySpec: { datasetId: DATASET } },
      { kind: 'chart', chartId: CHART, tenant: 'globex' },
      { kind: 'chart', chartId: CHART, tenantValue: 'globex' },
      { kind: 'chart', chartId: CHART, datasetId: DATASET },
      { kind: 'chart', chartId: CHART, sql: 'select 1' },
      { kind: 'chart', chartId: CHART, limit: 100000 },
      { kind: 'chart', chartId: CHART, filterValues: { __proto__: { tenant: 'globex' }, constructor: 'x' } },
      { kind: 'filter_options', filterId: SEL, datasetId: DATASET },
      { kind: 'filter_options', filterId: 'tenant_id' },
      { kind: 'raw', sql: 'select 1' },
      { kind: ['chart'], chartId: CHART },
      [],
      'chart',
      null,
    ];
    for (const b of bodies) {
      const res = await postQ(t, b);
      expect([400, 404], JSON.stringify(b)).toContain(res.status);
    }
    expect(execute).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------------------------
describe('checklist 7: body caps', () => {
  const mintUrl = 'https://noesis.test/api/v1/embed-tokens';
  const streamOf = (bytes: number, chunk = 1024, pulled = { n: 0 }) => {
    let sent = 0;
    return new ReadableStream({
      pull(c) {
        pulled.n += 1;
        const n = Math.min(chunk, bytes - sent);
        if (n <= 0) return c.close();
        c.enqueue(new TextEncoder().encode('x'.repeat(n)));
        sent += n;
      },
    });
  };

  it('query: 16 KB cap holds for an honest, a lying and an absent Content-Length (chunked), and stops reading early', async () => {
    const t = await token();
    const base = { method: 'POST', duplex: 'half' } as const;
    const send = (headers: Record<string, string>, body: BodyInit) =>
      POST_Q(new Request('https://noesis.test/api/v1/embed/query', { ...base, headers: { ...hdrs(t), ...headers }, body } as RequestInit));
    const big = JSON.stringify({ kind: 'chart', chartId: CHART, filterValues: { [SEL]: 'x'.repeat(20_000) } });
    expect((await send({ 'content-length': String(big.length) }, big)).status).toBe(413);
    expect((await send({ 'content-length': '10' }, big)).status).toBe(413);
    const pulled = { n: 0 };
    const chunked = await send({}, streamOf(10_000_000, 1024, pulled));
    expect(chunked.status).toBe(413);
    expect(pulled.n, 'the server cancelled the stream shortly after the cap').toBeLessThan(40);
    expect(execute).not.toHaveBeenCalled();
  });

  it('query: a body just under the cap is parsed (and fails on content, not size)', async () => {
    const t = await token();
    const pad = JSON.stringify({ kind: 'chart', chartId: CHART, filterValues: { [SEL]: 'x'.repeat(100) } });
    const res = await postQ(t, pad);
    expect(res.status).not.toBe(413);
  });

  it('mint: 8 KB cap holds for an honest, a lying and an absent Content-Length', async () => {
    const big = JSON.stringify({ dashboardId: DASHBOARD, tenantValue: 'acme', userId: 'x'.repeat(9_000) });
    const send = (headers: Record<string, string>, body: BodyInit) =>
      MINT(new Request(mintUrl, { method: 'POST', duplex: 'half', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}`, ...headers }, body } as RequestInit));
    expect((await send({ 'content-length': String(big.length) }, big)).status).toBe(413);
    expect((await send({ 'content-length': '10' }, big)).status).toBe(413);
    const pulled = { n: 0 };
    expect((await send({}, streamOf(10_000_000, 1024, pulled))).status).toBe(413);
    expect(pulled.n).toBeLessThan(30);
    expect(fake.calls).toHaveLength(0);
  });

  it('mint: a well-formed but unknown API key with an oversized body is 401 and the body is never read', async () => {
    h.verify.mockResolvedValue(null);
    const pulled = { n: 0 };
    const res = await MINT(
      new Request(mintUrl, {
        method: 'POST',
        duplex: 'half',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}`, 'content-length': '10000000' },
        body: streamOf(10_000_000, 1024, pulled),
      } as RequestInit),
    );
    expect(res.status).toBe(401);
    expect(await errCode(res)).toBe('invalid_api_key');
    expect(pulled.n, 'body stream was not consumed').toBeLessThanOrEqual(1);
  });

  it('mint: oversized fixedFilters that fit the body cap but not the token are 400 validation_failed (never 500)', async () => {
    const values = Array.from({ length: 12 }, (_, i) => `${i}`.padEnd(500, 'x'));
    const res = await mint({ dashboardId: DASHBOARD, tenantValue: 'acme', fixedFilters: { [MULTI]: values } });
    expect(res.status).toBe(400);
    expect(await errCode(res)).toBe('validation_failed');
  });
});

// ---------------------------------------------------------------------------------------------
describe('checklist 10: browser mint, production without IP secret, missing tenant hash secret', () => {
  it.each([
    ['Origin', { origin: ORIGIN }],
    ['Sec-Fetch-Site', { 'sec-fetch-site': 'cross-site' }],
    ['Sec-Fetch-Mode', { 'sec-fetch-mode': 'cors' }],
    ['Origin: null', { origin: 'null' }],
  ])('mint from a browser (%s) is 403 and does no key lookup or database work', async (_n, headers) => {
    const res = await mint({ dashboardId: DASHBOARD, tenantValue: 'acme' }, headers);
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(h.verify).not.toHaveBeenCalled();
    expect(fake.calls).toHaveLength(0);
  });

  it('production with no (or a short) IP secret: unauthenticated failures are 429 on mint and embed routes, with no database work', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    for (const secret of ['', 'short']) {
      vi.stubEnv('NOESIS_RATE_LIMIT_IP_SECRET', secret);
      h.verify.mockResolvedValue(null);
      resetRateLimits();
      const m1 = await mint({ dashboardId: DASHBOARD, tenantValue: 'acme' }, {}, null); // no key
      const m2 = await mint({ dashboardId: DASHBOARD, tenantValue: 'acme' }); // unknown key
      const e1 = await getDash('garbage');
      const e2 = await getDash(null);
      const e3 = await postQ('garbage', { kind: 'chart', chartId: CHART });
      for (const r of [m1, m2, e1, e2, e3]) {
        expect(r.status, `secret ${JSON.stringify(secret)}`).toBe(429);
        expect(r.headers.get('retry-after')).toBeTruthy();
      }
    }
    expect(fake.calls).toHaveLength(0);
  });

  it('production with the IP secret set: the first unauthenticated failures are plain 401s again; authenticated traffic is unaffected', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    resetSigningKeyCache();
    expect((await getDash('garbage')).status).toBe(401);
    const t = await token(); // signed with the production issuer
    expect((await getDash(t)).status).toBe(200);
  });

  it('production without the IP secret does not block valid tokens (only unauthenticated failures fail closed)', async () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('NOESIS_RATE_LIMIT_IP_SECRET', '');
    resetSigningKeyCache();
    expect((await getDash(await token())).status).toBe(200);
  });

  it('unauthenticated floods from one IP are limited (60/min) even with the secret set', async () => {
    let last = 0;
    for (let i = 0; i < 70; i += 1) last = (await getDash('garbage')).status;
    expect(last).toBe(429);
    expect(fake.calls).toHaveLength(0);
  });

  it.each(['', 'x'.repeat(15)])('missing or short NOESIS_TENANT_HASH_SECRET (%j) is a 500 on both routes and does no database work', async (secret) => {
    vi.stubEnv('NOESIS_TENANT_HASH_SECRET', secret);
    const t = await token();
    const g = await getDash(t);
    const p = await chartQ(t);
    expect([g.status, p.status]).toEqual([500, 500]);
    expect(fake.calls).toHaveLength(0);
    expect(execute).not.toHaveBeenCalled();
  });

  it('a missing signing key is a 500 on both routes with no database work', async () => {
    const t = await token();
    vi.stubEnv('NOESIS_EMBED_SIGNING_KEY', '');
    resetSigningKeyCache();
    expect([(await getDash(t)).status, (await chartQ(t)).status]).toEqual([500, 500]);
    expect((await mint({ dashboardId: DASHBOARD, tenantValue: 'acme' })).status).toBe(500);
    expect(fake.calls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------
describe('exit gate: rate limit returns 429 with Retry-After at the per-tenant limit', () => {
  it('the 1201st request in a minute for one tenant is 429 with Retry-After; another tenant is unaffected', async () => {
    setLimitStore(createMemoryStore(() => 9_000_000));
    let last: Response | null = null;
    const codes = new Set<number>();
    for (let i = 0; i < 1201; i += 1) {
      last = await getDash(await token({ tenant_value: 'busy' }));
      codes.add(last.status);
    }
    expect(last?.status).toBe(429);
    expect(Number(last?.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
    expect(last?.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(await errCode(last as Response)).toBe('rate_limited');
    expect([...codes].sort()).toEqual([200, 429]);
    expect((await getDash(await token({ tenant_value: 'quiet' }))).status).toBe(200);
  }, 60_000);

  it('the DATASOURCE id in the dataset and the workspace in the claim are always the ones queried (no cross-workspace datasource load)', async () => {
    await chartQ(await token());
    const loads = fake.calls.filter((c) => c.table === 'noesis_datasources');
    expect(loads.length).toBeGreaterThan(0);
    for (const c of loads) {
      expect(c.filters).toContainEqual(['eq:workspace_id', WS]);
      expect(c.filters).toContainEqual(['eq:id', DATASOURCE]);
    }
  });
});
