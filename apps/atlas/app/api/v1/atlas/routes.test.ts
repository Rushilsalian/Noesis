import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HpiSeries,
  MicromarketShapes,
  MicromarketSummary,
  ProjectsPage,
  TrendsResponse,
} from '@noesis/shared';

type Result = { data: unknown; error: { code?: string } | null };

const getUser = vi.fn();
const rpcHandlers = new Map<string, (args: Record<string, unknown>) => Result>();
const tables = new Map<string, Result>();
const rpcCalls: { fn: string; args: Record<string, unknown> }[] = [];

const selectCalls: { table: string; eq: [string, string][] }[] = [];

function chain(result: Result, rec?: { table: string; eq: [string, string][] }) {
  const q = {
    in: () => q,
    eq: (k: string, v: string) => {
      rec?.eq.push([k, v]);
      return q;
    },
    order: () => q,
    then: <T>(res: (r: Result) => T) => Promise.resolve(result).then(res),
  };
  return q;
}

const fakeDb = {
  rpc: (fn: string, args: Record<string, unknown>) => {
    rpcCalls.push({ fn, args });
    const h = rpcHandlers.get(fn);
    return Promise.resolve(h ? h(args) : { data: null, error: { code: 'XX000' } });
  },
  from: (table: string) => ({
    select: () => {
      const rec = { table, eq: [] as [string, string][] };
      selectCalls.push(rec);
      return chain(tables.get(table) ?? { data: [], error: null }, rec);
    },
  }),
};

vi.mock('@noesis/db/server', () => ({ createServerSupabase: async () => ({ auth: { getUser } }) }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => fakeDb }));

import { GET as getShapes } from './micromarkets/route';
import { GET as getSummary } from './micromarkets/summary/route';
import { GET as getProjects } from './micromarkets/[id]/projects/route';
import { GET as getTrends } from './trends/route';
import { GET as getHpi } from './context/hpi/route';

const WS = '11111111-1111-4111-8111-111111111111';
const MM1 = '22222222-2222-4222-8222-222222222222';
const MM2 = '33333333-3333-4333-8333-333333333333';
const USER = '44444444-4444-4444-8444-444444444444';
const BASE = 'https://atlas.test/api/v1/atlas';

type Call = (qs: string, headers?: Record<string, string>) => Promise<Response>;
const req = (path: string, headers: Record<string, string> = {}) => new Request(`${BASE}${path}`, { headers });

const routes: { name: string; call: Call; ok: string }[] = [
  { name: 'shapes', call: (qs, h) => getShapes(req(`/micromarkets?${qs}`, h)), ok: `workspaceId=${WS}` },
  { name: 'summary', call: (qs, h) => getSummary(req(`/micromarkets/summary?${qs}`, h)), ok: `workspaceId=${WS}&from=2025-01&to=2025-03` },
  {
    name: 'projects',
    call: (qs, h) => getProjects(req(`/micromarkets/${MM1}/projects?${qs}`, h), { params: Promise.resolve({ id: MM1 }) }),
    ok: `workspaceId=${WS}&from=2025-01&to=2025-03`,
  },
  { name: 'trends', call: (qs, h) => getTrends(req(`/trends?${qs}`, h)), ok: `workspaceId=${WS}&ids=${MM1},${MM2}&from=2025-01&to=2025-02` },
  { name: 'hpi', call: (qs, h) => getHpi(req(`/context/hpi?${qs}`, h)), ok: `workspaceId=${WS}` },
];

const source = (slug: string, at: string | null) => ({
  slug,
  name: `${slug} name`,
  attribution: `${slug} attribution`,
  last_ingested_at: at,
});

function resetHappy(): void {
  getUser.mockReset().mockResolvedValue({ data: { user: { id: USER } }, error: null });
  rpcCalls.length = 0;
  selectCalls.length = 0;
  rpcHandlers.clear();
  tables.clear();
  rpcHandlers.set('noesis_atlas_access', () => ({ data: 'ok', error: null }));
  rpcHandlers.set('noesis_rate_limit_hit', () => ({ data: [{ allowed: true, retry_after_s: 0 }], error: null }));
  rpcHandlers.set('noesis_atlas_micromarket_shapes', () => ({
    data: {
      type: 'FeatureCollection',
      boundaryVersion: 3,
      features: [
        {
          type: 'Feature',
          id: MM1,
          geometry: { type: 'MultiPolygon', coordinates: [[[[72.8, 19.0], [72.9, 19.0], [72.9, 19.1], [72.8, 19.0]]]] },
          properties: { id: MM1, slug: 'bandra', name: 'Bandra', district: 'Mumbai Suburban' },
        },
      ],
    },
    error: null,
  }));
  rpcHandlers.set('noesis_atlas_micromarket_summary', () => ({
    data: [
      { micromarket_id: MM1, projects_total: 10, projects_registered: 4, units_launched: 200, units_known_projects: 3, completions_due: 2, unmatched_count: 0, ambiguous_count: 0 },
      { micromarket_id: null, projects_total: 7, projects_registered: 0, units_launched: 0, units_known_projects: 0, completions_due: 0, unmatched_count: 5, ambiguous_count: 2 },
    ],
    error: null,
  }));
  rpcHandlers.set('noesis_atlas_trends', () => ({
    data: [
      { micromarket_id: MM1, month: '2025-01-01', projects_registered: 1, units_launched: 10, units_known_projects: 1, completions_due: 0 },
      { micromarket_id: MM1, month: '2025-02-01', projects_registered: 0, units_launched: 0, units_known_projects: 0, completions_due: 1 },
      { micromarket_id: MM2, month: '2025-01-01', projects_registered: 2, units_launched: 0, units_known_projects: 0, completions_due: 0 },
      { micromarket_id: MM2, month: '2025-02-01', projects_registered: 0, units_launched: 0, units_known_projects: 0, completions_due: 0 },
    ],
    error: null,
  }));
  rpcHandlers.set('noesis_atlas_projects_page', (args) => {
    const n = Number(args.p_limit);
    const rows = Array.from({ length: n }, (_, i) => ({
      external_ref: `P${i}`,
      name: `Project ${i}`,
      promoter_type: 'Company',
      developer: null,
      status: 'New',
      registration_date: '2025-02-01',
      completion_date_original: null,
      possession_date: '2027-01-01',
      page_cursor: `2025-02-01|P${i}`,
    }));
    return { data: rows, error: null };
  });
  tables.set('noesis_atlas_city_hpi', {
    data: [
      { city: 'Mumbai', quarter_start: '2025-01-01', index_value: '101.50', base_period: '2010-11=100', published_label: 'RBI HPI' },
      { city: 'Mumbai', quarter_start: '2025-04-01', index_value: 103, base_period: '2010-11=100', published_label: 'RBI HPI' },
    ],
    error: null,
  });
  tables.set('noesis_atlas_sources', {
    data: [source('osm', '2026-12-01T10:00:00Z'), source('maharera', '2026-12-02T01:15:00Z'), source('rbi_hpi', null)],
    error: null,
  });
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  resetHappy();
});

describe.each(routes)('GET $name', ({ call, ok }) => {
  it('401 without a session', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await call(ok);
    expect(res.status).toBe(401);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('unauthenticated');
    expect(rpcCalls).toHaveLength(0);
  });

  it('rate-limit hit and access check are issued together, right after the session check', async () => {
    const order: string[] = [];
    rpcHandlers.set('noesis_rate_limit_hit', () => {
      order.push('limit');
      return { data: [{ allowed: true, retry_after_s: 0 }], error: null };
    });
    rpcHandlers.set('noesis_atlas_access', () => {
      order.push('access');
      return { data: 'ok', error: null };
    });
    await call(ok);
    const fns = rpcCalls.map((c) => c.fn);
    expect(fns.slice(0, 2).sort()).toEqual(['noesis_atlas_access', 'noesis_rate_limit_hit']);
    expect(order.sort()).toEqual(['access', 'limit']);
  });

  it('a non-member still consumes a rate-limit hit', async () => {
    rpcHandlers.set('noesis_atlas_access', () => ({ data: 'not_member', error: null }));
    expect((await call(ok)).status).toBe(404);
    expect(rpcCalls.filter((c) => c.fn === 'noesis_rate_limit_hit')).toHaveLength(1);
    expect(rpcCalls.map((c) => c.fn).filter((f) => f !== 'noesis_atlas_access' && f !== 'noesis_rate_limit_hit')).toHaveLength(0);
  });

  it('404 for a non-member (no plan state leaked)', async () => {
    rpcHandlers.set('noesis_atlas_access', () => ({ data: 'not_member', error: null }));
    const res = await call(ok);
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('not_found');
  });

  it('403 atlas_plan_required without the plan', async () => {
    rpcHandlers.set('noesis_atlas_access', () => ({ data: 'no_plan', error: null }));
    const res = await call(ok);
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('atlas_plan_required');
  });

  it('429 when over the per-user limit, with Retry-After and no data call', async () => {
    rpcHandlers.set('noesis_rate_limit_hit', () => ({ data: [{ allowed: false, retry_after_s: 17 }], error: null }));
    const res = await call(ok);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('17');
    expect(rpcCalls.map((c) => c.fn).filter((f) => f.startsWith('noesis_atlas_') && f !== 'noesis_atlas_access')).toHaveLength(0);
  });

  it('429 (fail closed) when the limiter errors', async () => {
    rpcHandlers.set('noesis_rate_limit_hit', () => ({ data: null, error: { code: 'XX000' } }));
    const res = await call(ok);
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('5');
  });

  it('400 for a missing or unknown workspaceId and never touches the database', async () => {
    expect((await call('')).status).toBe(400);
    expect((await call(`${ok}&bogus=1`)).status).toBe(400);
    expect((await call(ok.replace(WS, 'not-a-uuid'))).status).toBe(400);
    expect(rpcCalls).toHaveLength(0);
  });

  it('500 (typed, no detail) when the data function fails', async () => {
    for (const fn of [...rpcHandlers.keys()]) {
      if (fn !== 'noesis_atlas_access' && fn !== 'noesis_rate_limit_hit') rpcHandlers.set(fn, () => ({ data: null, error: { code: 'XX000' } }));
    }
    tables.set('noesis_atlas_city_hpi', { data: null, error: { code: 'XX000' } });
    const res = await call(ok);
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('internal');
  });
});

describe('query validation (400)', () => {
  it('summary: to before from', async () => {
    const res = await getSummary(req(`/micromarkets/summary?workspaceId=${WS}&from=2025-05&to=2025-01`));
    expect(res.status).toBe(400);
  });
  it('summary: range over 120 months and malformed month', async () => {
    expect((await getSummary(req(`/micromarkets/summary?workspaceId=${WS}&from=2010-01&to=2025-01`))).status).toBe(400);
    expect((await getSummary(req(`/micromarkets/summary?workspaceId=${WS}&from=2025-13&to=2025-14`))).status).toBe(400);
  });
  it('trends: more than 4 ids', async () => {
    const ids = [MM1, MM2, WS, USER, '55555555-5555-4555-8555-555555555555'].join(',');
    const res = await getTrends(req(`/trends?workspaceId=${WS}&ids=${ids}&from=2025-01&to=2025-02`));
    expect(res.status).toBe(400);
  });
  it('trends: no ids, bad id, to before from', async () => {
    expect((await getTrends(req(`/trends?workspaceId=${WS}&from=2025-01&to=2025-02`))).status).toBe(400);
    expect((await getTrends(req(`/trends?workspaceId=${WS}&ids=nope&from=2025-01&to=2025-02`))).status).toBe(400);
    expect((await getTrends(req(`/trends?workspaceId=${WS}&ids=${MM1}&from=2025-03&to=2025-02`))).status).toBe(400);
  });
  it('projects: bad id, bad limit, repeated key', async () => {
    expect((await getProjects(req(`/micromarkets/x/projects?workspaceId=${WS}`), { params: Promise.resolve({ id: 'x' }) })).status).toBe(400);
    expect((await getProjects(req(`/micromarkets/${MM1}/projects?workspaceId=${WS}&limit=51`), { params: Promise.resolve({ id: MM1 }) })).status).toBe(400);
    expect((await getProjects(req(`/micromarkets/${MM1}/projects?workspaceId=${WS}&workspaceId=${WS}`), { params: Promise.resolve({ id: MM1 }) })).status).toBe(400);
  });
  it('400 body carries typed details', async () => {
    const res = await getSummary(req(`/micromarkets/summary?workspaceId=${WS}&from=2025-05&to=2025-01`));
    const body = (await res.json()) as { error: { code: string; details?: { path: string }[] } };
    expect(body.error.code).toBe('validation_failed');
    expect(body.error.details?.[0]?.path).toBe('to');
  });
  it('400 body omits details without a session (still 400, not 401)', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await getSummary(req(`/micromarkets/summary?workspaceId=${WS}&from=2025-05&to=2025-01`));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; details?: unknown } };
    expect(body.error.code).toBe('validation_failed');
    expect('details' in body.error).toBe(false);
  });
});

describe('shapes: 200, ETag and 304', () => {
  it('returns the contract shape, ETag = boundaryVersion + content hash, and cache headers', async () => {
    const res = await getShapes(req(`/micromarkets?workspaceId=${WS}`));
    expect(res.status).toBe(200);
    expect(res.headers.get('ETag')).toMatch(/^"3-[0-9a-f]{24}"$/);
    expect(res.headers.get('Cache-Control')).toBe('private, no-cache');
    const body = MicromarketShapes.parse(await res.json());
    expect(body.boundaryVersion).toBe(3);
    expect(body.features[0]?.properties.slug).toBe('bandra');
    expect(body.meta.sources.map((s) => s.slug)).toEqual(['osm']);
    expect(rpcCalls.find((c) => c.fn === 'noesis_atlas_micromarket_shapes')?.args).toEqual({ p_city: 'MMR' });
  });

  it('304 with no body when If-None-Match matches (strong, weak, list)', async () => {
    const etag = (await getShapes(req(`/micromarkets?workspaceId=${WS}`))).headers.get('ETag') ?? '';
    expect(etag).not.toBe('');
    for (const inm of [etag, `W/${etag}`, `"1", ${etag}`, '*']) {
      const res = await getShapes(req(`/micromarkets?workspaceId=${WS}`, { 'if-none-match': inm }));
      expect(res.status).toBe(304);
      expect(res.headers.get('ETag')).toBe(etag);
      expect(res.headers.get('Cache-Control')).toBe('private, no-cache');
      expect(await res.text()).toBe('');
    }
  });

  it('200 when If-None-Match is stale', async () => {
    const res = await getShapes(req(`/micromarkets?workspaceId=${WS}`, { 'if-none-match': '"3"' }));
    expect(res.status).toBe(200);
  });

  it('still enforces auth before answering 304', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await getShapes(req(`/micromarkets?workspaceId=${WS}`, { 'if-none-match': '"3"' }));
    expect(res.status).toBe(401);
  });
});

describe('200 payloads and meta', () => {
  it('summary maps rows, the city row and attribution; defaults the range when omitted', async () => {
    const res = await getSummary(req(`/micromarkets/summary?workspaceId=${WS}&from=2025-01&to=2025-03&statuses=New, Lapsed`));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=60');
    const body = MicromarketSummary.parse(await res.json());
    expect(body.rows).toEqual([
      { micromarketId: MM1, projectsTotal: 10, projectsRegistered: 4, unitsLaunched: 200, unitsKnownProjects: 3, completionsDue: 2 },
    ]);
    expect(body.unmatched).toEqual({ count: 5, ambiguous: 2 });
    expect(body.meta.sources).toEqual([
      { slug: 'maharera', name: 'maharera name', attribution: 'maharera attribution', asOf: '2026-12-02' },
      { slug: 'osm', name: 'osm name', attribution: 'osm attribution', asOf: '2026-12-01' },
    ]);
    expect(rpcCalls.find((c) => c.fn === 'noesis_atlas_micromarket_summary')?.args).toEqual({
      p_city: 'MMR',
      p_from: '2025-01-01',
      p_to: '2025-03-01',
      p_statuses: ['New', 'Lapsed'],
    });

    rpcCalls.length = 0;
    const def = await getSummary(req(`/micromarkets/summary?workspaceId=${WS}`));
    expect(def.status).toBe(200);
    expect(rpcCalls.find((c) => c.fn === 'noesis_atlas_micromarket_summary')?.args.p_statuses).toBeUndefined();
  });

  it('trends groups per requested id and shortens months', async () => {
    const res = await getTrends(req(`/trends?workspaceId=${WS}&ids=${MM2},${MM1}&from=2025-01&to=2025-02`));
    expect(res.status).toBe(200);
    const body = TrendsResponse.parse(await res.json());
    expect(body.series.map((s) => s.micromarketId)).toEqual([MM2, MM1]);
    expect(body.series[1]?.points[1]).toEqual({ month: '2025-02', projectsRegistered: 0, unitsLaunched: 0, unitsKnownProjects: 0, completionsDue: 1 });
    expect(body.meta.sources.length).toBe(2);
  });

  it('projects pages with a cursor only when more rows exist', async () => {
    const res = await getProjects(req(`/micromarkets/${MM1}/projects?workspaceId=${WS}&from=2025-01&to=2025-03&limit=2`), {
      params: Promise.resolve({ id: MM1 }),
    });
    expect(res.status).toBe(200);
    const body = ProjectsPage.parse(await res.json());
    expect(body.rows.map((r) => r.externalRef)).toEqual(['P0', 'P1']);
    expect(body.cursor).toBe('2025-02-01|P1');
    expect(rpcCalls.find((c) => c.fn === 'noesis_atlas_projects_page')?.args.p_limit).toBe(3);

    rpcHandlers.set('noesis_atlas_projects_page', () => ({ data: [], error: null }));
    const last = await getProjects(req(`/micromarkets/${MM1}/projects?workspaceId=${WS}&from=2025-01&to=2025-03`), {
      params: Promise.resolve({ id: MM1 }),
    });
    expect(ProjectsPage.parse(await last.json()).cursor).toBeNull();
  });

  it('hpi returns the series with only the rbi_hpi source', async () => {
    const res = await getHpi(req(`/context/hpi?workspaceId=${WS}`));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, no-cache');
    expect(res.headers.get('ETag')).toMatch(/^"[0-9a-f]{24}"$/);
    const body = HpiSeries.parse(await res.json());
    expect(body.points).toEqual([
      { quarter: '2025-01-01', value: 101.5 },
      { quarter: '2025-04-01', value: 103 },
    ]);
    expect(body.meta.sources).toEqual([{ slug: 'rbi_hpi', name: 'rbi_hpi name', attribution: 'rbi_hpi attribution', asOf: null }]);
  });

  it('hpi: 304 on a matching ETag after auth; the ETag changes with the data; only approved sources are queried', async () => {
    const first = await getHpi(req(`/context/hpi?workspaceId=${WS}`));
    const etag = first.headers.get('ETag') ?? '';
    const hit = await getHpi(req(`/context/hpi?workspaceId=${WS}`, { 'if-none-match': etag }));
    expect(hit.status).toBe(304);
    expect(hit.headers.get('Cache-Control')).toBe('private, no-cache');
    expect(selectCalls.some((c) => c.table === 'noesis_atlas_city_hpi' && c.eq.some(([k, v]) => k === 'noesis_atlas_sources.status' && v === 'approved'))).toBe(true);

    getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await getHpi(req(`/context/hpi?workspaceId=${WS}`, { 'if-none-match': etag }))).status).toBe(401);
    getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });

    tables.set('noesis_atlas_city_hpi', {
      data: [{ city: 'Mumbai', quarter_start: '2025-01-01', index_value: 101.5, base_period: '2010-11=100', published_label: 'RBI HPI' }],
      error: null,
    });
    const changed = await getHpi(req(`/context/hpi?workspaceId=${WS}`, { 'if-none-match': etag }));
    expect(changed.status).toBe(200);
    expect(changed.headers.get('ETag')).not.toBe(etag);
  });

  it('never logs request values', async () => {
    const spy = vi.spyOn(console, 'error');
    rpcHandlers.set('noesis_atlas_micromarket_summary', () => ({ data: null, error: { code: '42501' } }));
    await getSummary(req(`/micromarkets/summary?workspaceId=${WS}&from=2025-01&to=2025-03&statuses=SecretStatus`));
    const logged = spy.mock.calls.flat().join(' ');
    expect(logged).toContain('42501');
    expect(logged).not.toContain('SecretStatus');
    expect(logged).not.toContain(WS);
  });
});
