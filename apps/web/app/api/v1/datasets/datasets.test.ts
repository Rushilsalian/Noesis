import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DASHBOARD,
  chartRow,
  DATASET,
  DATASOURCE,
  USER,
  WS,
  chartSpecJson,
  datasetRow,
  datasourceRow,
  makeFakeDb,
  type Call,
  type Reply,
} from '../../../../lib/server/embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { configureEmbedEngine } from '../../../../lib/server/embed/engine';
import { GET, POST } from './route';
import { DELETE, PATCH } from './[id]/route';
import { rowToChart } from '../../../../lib/server/embed/mappers';
import { createMemoryStore } from '../../../../lib/server/rate-limit/memory-store';
import { setLimitStore } from '../../../../lib/server/rate-limit';

let role: string | null;
let datasourceType: string;
let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeDb>;

const json = (url: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://app.example.com${url}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const ctx = (id = DATASET) => ({ params: Promise.resolve({ id }) });

const pgConfig = { host: 'db.example.com', port: 5432, database: 'd', user: 'u', ssl: { mode: 'require' } };

const validCreate = {
  workspaceId: WS,
  datasourceId: DATASOURCE,
  name: 'Orders',
  source: { schema: 'public', table: 'noesis_demo_orders' },
  dimensions: [{ name: 'region', label: 'Region', column: 'region', type: 'string' }],
  measures: [{ name: 'orders', label: 'Orders', agg: 'count', column: null }],
  tenantColumn: 'tenant_id',
  tenantColumnType: 'string',
  embeddable: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  configureEmbedEngine({
    getConnector: () => Promise.reject(new Error('no connector in route tests')),
    verifySource: () => Promise.resolve({ ok: true }),
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  datasourceType = 'demo';
  replies = (c) => {
    if (c.table === 'noesis_workspace_members') return { data: role ? { role } : null };
    if (c.table === 'noesis_datasources') {
      return datasourceType === 'postgres'
        ? { data: datasourceRow({ type: 'postgres', secret_ciphertext: 'v1.a.b.c', config: pgConfig }) }
        : { data: datasourceRow() };
    }
    if (c.table === 'noesis_datasets') {
      if (c.op === 'select') return { data: datasetRow() };
      return { data: datasetRow() };
    }
    return { data: [] };
  };
  fake = makeFakeDb((c) => replies(c));
  h.db = fake.db;
});

const writes = () => fake.calls.filter((c) => c.table === 'noesis_datasets' && c.op !== 'select');

describe('auth order', () => {
  it('403 cross-origin before any session or DB work', async () => {
    const res = await POST(json('/api/v1/datasets', 'POST', validCreate, { origin: 'https://evil.com' }));
    expect(res.status).toBe(403);
    expect(h.getUser).not.toHaveBeenCalled();
    expect(fake.calls).toHaveLength(0);
  });

  it('401 without a session, no DB work', async () => {
    h.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'x' } });
    const res = await GET(json(`/api/v1/datasets?workspaceId=${WS}`, 'GET'));
    expect(res.status).toBe(401);
    expect(fake.calls).toHaveLength(0);
  });

  it('404 for non-members, 403 for viewers writing', async () => {
    role = null;
    expect((await GET(json(`/api/v1/datasets?workspaceId=${WS}`, 'GET'))).status).toBe(404);
    role = 'viewer';
    expect((await POST(json('/api/v1/datasets', 'POST', validCreate))).status).toBe(403);
    expect(writes()).toHaveLength(0);
    replies = (c) =>
      c.table === 'noesis_workspace_members' ? { data: { role } } : { data: [datasetRow()] };
    expect((await GET(json(`/api/v1/datasets?workspaceId=${WS}`, 'GET'))).status).toBe(200);
  });
});

describe('POST /api/v1/datasets', () => {
  it('creates a dataset on the demo tables', async () => {
    const res = await POST(json('/api/v1/datasets', 'POST', validCreate));
    expect(res.status).toBe(201);
    const ins = writes()[0]!;
    expect(ins.op).toBe('insert');
    expect(ins.values).toMatchObject({ source_kind: 'table', workspace_id: WS });
  });

  it.each([
    ['pg_catalog', 'pg_proc'],
    ['information_schema', 'tables'],
    ['public', 'noesis_workspaces'],
    ['PUBLIC', 'noesis_demo_orders'],
    ['public', 'NOESIS_DEMO_ORDERS'],
    ['public', '"noesis_demo_orders"'],
  ])('rejects demo source %s.%s without writing', async (schema, table) => {
    const res = await POST(json('/api/v1/datasets', 'POST', { ...validCreate, source: { schema, table } }));
    expect(res.status).toBe(400);
    expect(writes()).toHaveLength(0);
  });

  it('allows other sources on a real datasource', async () => {
    datasourceType = 'postgres';
    const res = await POST(
      json('/api/v1/datasets', 'POST', { ...validCreate, source: { schema: 'sales', table: 'orders' } }),
    );
    expect(res.status).toBe(201);
  });

  it('rejects extra keys (strict contracts) and malicious identifiers', async () => {
    expect((await POST(json('/api/v1/datasets', 'POST', { ...validCreate, sourceKind: 'sql' }))).status).toBe(400);
    expect(
      (await POST(json('/api/v1/datasets', 'POST', { ...validCreate, source: { schema: 'public', table: 't', database: 'x' } })))
        .status,
    ).toBe(400);
    expect(
      (
        await POST(
          json('/api/v1/datasets', 'POST', {
            ...validCreate,
            dimensions: [{ name: 'region', label: 'R', column: 'a"; drop table x;--', type: 'string' }],
          }),
        )
      ).status,
    ).toBe(400);
    expect(writes()).toHaveLength(0);
  });
});

describe('PATCH /api/v1/datasets/:id', () => {
  it('409 version_conflict on stale version', async () => {
    const res = await PATCH(json(`/api/v1/datasets/${DATASET}`, 'PATCH', { version: 1, name: 'x' }), ctx());
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('version_conflict');
    expect(writes()).toHaveLength(0);
  });

  it('409 version_conflict when the guarded update matches no row', async () => {
    replies = (c) => {
      if (c.table === 'noesis_workspace_members') return { data: { role } };
      if (c.table === 'noesis_datasources') return { data: datasourceRow() };
      if (c.table === 'noesis_datasets' && c.op === 'update') return { data: null };
      if (c.table === 'noesis_datasets') return { data: datasetRow() };
      return { data: [] };
    };
    const res = await PATCH(json(`/api/v1/datasets/${DATASET}`, 'PATCH', { version: 2, name: 'x' }), ctx());
    expect(res.status).toBe(409);
    const upd = fake.calls.find((c) => c.op === 'update')!;
    expect(upd.filters).toContainEqual(['eq:version', 2]);
  });

  it('re-validates the merged dataset (embeddable without tenant column)', async () => {
    const res = await PATCH(
      json(`/api/v1/datasets/${DATASET}`, 'PATCH', { version: 2, tenantColumn: null, tenantColumnType: null }),
      ctx(),
    );
    expect(res.status).toBe(400);
    expect(writes()).toHaveLength(0);
  });

  it('409 in_use with chart ids when a used field is removed', async () => {
    replies = (c) => {
      if (c.table === 'noesis_workspace_members') return { data: { role } };
      if (c.table === 'noesis_datasources') return { data: datasourceRow() };
      if (c.table === 'noesis_charts') return { data: [{ id: CHART, query_spec: chartSpecJson }] };
      if (c.table === 'noesis_datasets') return { data: datasetRow() };
      return { data: [] };
    };
    const res = await PATCH(json(`/api/v1/datasets/${DATASET}`, 'PATCH', { version: 2, dimensions: [] }), ctx());
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe('in_use');
    expect(body.error.details[0].path).toBe(`charts.${CHART}`);
  });

  it('rejects moving a demo dataset onto a catalog table', async () => {
    const res = await PATCH(
      json(`/api/v1/datasets/${DATASET}`, 'PATCH', { version: 2, source: { schema: 'pg_catalog', table: 'pg_proc' } }),
      ctx(),
    );
    expect(res.status).toBe(400);
    expect(writes()).toHaveLength(0);
  });
});

describe('DELETE /api/v1/datasets/:id', () => {
  it('409 in_use when charts exist', async () => {
    replies = (c) => {
      if (c.table === 'noesis_workspace_members') return { data: { role } };
      if (c.table === 'noesis_charts') return { data: [{ id: CHART, query_spec: chartSpecJson }] };
      if (c.table === 'noesis_datasets') return { data: datasetRow() };
      return { data: [] };
    };
    const res = await DELETE(json(`/api/v1/datasets/${DATASET}`, 'DELETE'), ctx());
    expect(res.status).toBe(409);
    expect(writes()).toHaveLength(0);
  });

  it('204 when unused; bad id is 400', async () => {
    expect((await DELETE(json(`/api/v1/datasets/${DATASET}`, 'DELETE'), ctx())).status).toBe(204);
    expect((await DELETE(json('/api/v1/datasets/nope', 'DELETE'), ctx('nope'))).status).toBe(400);
  });
});

beforeEach(() => setLimitStore(createMemoryStore()));

describe('tenant column type check on save (MySQL "12abc" = 12 coercion)', () => {
  const withTypes = (types: Map<string, string> | null) =>
    configureEmbedEngine({
      getConnector: () => Promise.reject(new Error('no connector in route tests')),
      verifySource: () => Promise.resolve({ ok: true }),
      columnTypes: async () => types,
    });

  it('rejects an embeddable dataset whose declared type does not match the real column', async () => {
    withTypes(new Map([['tenant_id', 'integer']]));
    const res = await POST(json('/api/v1/datasets', 'POST', validCreate));
    expect(res.status).toBe(400);
    expect(JSON.stringify(await res.json())).toContain('tenantColumnType');
    expect(writes()).toHaveLength(0);
  });

  it('accepts a matching type', async () => {
    withTypes(new Map([['tenant_id', 'character varying']]));
    expect((await POST(json('/api/v1/datasets', 'POST', validCreate))).status).toBe(201);
  });

  it('rejects when the column type cannot be determined', async () => {
    withTypes(new Map());
    expect((await POST(json('/api/v1/datasets', 'POST', validCreate))).status).toBe(400);
    withTypes(null);
    expect((await POST(json('/api/v1/datasets', 'POST', validCreate))).status).toBe(400);
  });

  it('is not applied to non-embeddable datasets', async () => {
    withTypes(new Map([['tenant_id', 'integer']]));
    const res = await POST(json('/api/v1/datasets', 'POST', { ...validCreate, embeddable: false }));
    expect(res.status).toBe(201);
  });

  it('is applied on PATCH too', async () => {
    withTypes(new Map([['tenant_id', 'integer']]));
    const res = await PATCH(json(`/api/v1/datasets/${DATASET}`, 'PATCH', { version: 2, embeddable: true }), ctx());
    expect(res.status).toBe(400);
    expect(writes()).toHaveLength(0);
  });
});

describe('strict tenant type check for datasets served by a published dashboard', () => {
  const published = {
    id: DASHBOARD,
    workspaceId: WS,
    name: 'Sales',
    slug: 'sales',
    status: 'published',
    version: 4,
    publishedAt: '2026-12-02T00:00:00.000Z',
    filters: [],
    charts: [rowToChart(chartRow())],
  };
  const setup = (used: boolean, dsStatus: string, types: () => Promise<Map<string, string> | null>) => {
    configureEmbedEngine({
      getConnector: () => Promise.reject(new Error('no connector in route tests')),
      verifySource: () => Promise.resolve({ ok: true }),
      columnTypes: types,
    });
    const prev = replies;
    replies = (c) => {
      if (c.table === 'noesis_dashboards') return { data: used ? [{ published_spec: published }] : [] };
      if (c.table === 'noesis_datasources') return { data: datasourceRow({ status: dsStatus }) };
      return prev(c);
    };
    fake = makeFakeDb((c) => replies(c));
    h.db = fake.db;
  };
  const rename = () => PATCH(json(`/api/v1/datasets/${DATASET}`, 'PATCH', { version: 2, name: 'Renamed' }), ctx());

  it('an inactive datasource (e.g. just reconfigured) blocks any save: unverifiable fails closed', async () => {
    setup(true, 'pending', async () => new Map([['tenant_id', 'text']]));
    expect((await rename()).status).toBe(400);
    expect(writes()).toHaveLength(0);
  });
  it('a type mismatch or a connector failure blocks the save', async () => {
    setup(true, 'active', async () => new Map([['tenant_id', 'integer']]));
    expect((await rename()).status).toBe(400);
    setup(true, 'active', async () => Promise.reject(new Error('unreachable')));
    expect((await rename()).status).toBe(400);
  });
  it('a matching type passes, and an unpublished dataset on an inactive datasource is skipped', async () => {
    setup(true, 'active', async () => new Map([['tenant_id', 'text']]));
    expect((await rename()).status).toBe(200);
    setup(false, 'pending', async () => Promise.reject(new Error('unreachable')));
    expect((await rename()).status).toBe(200);
  });
  it('unreadable published specs fail closed', async () => {
    setup(false, 'pending', async () => new Map([['tenant_id', 'text']]));
    const prev = replies;
    replies = (c) => (c.table === 'noesis_dashboards' ? { error: { code: 'XX000' } } : prev(c));
    expect((await rename()).status).toBe(400);
  });
});
