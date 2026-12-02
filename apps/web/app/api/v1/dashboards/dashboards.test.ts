import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DASHBOARD,
  USER,
  WS,
  chartRow,
  dashboardRow,
  datasetRow,
  datasourceRow,
  makeFakeDb,
  type Call,
  type Reply,
} from '../../../../lib/server/embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));
vi.mock('@noesis/db/server', () => ({
  createServerSupabase: async () => ({ auth: { getUser: h.getUser } }),
}));

import { POST } from './route';
import { DELETE, GET, PATCH } from './[id]/route';
import { POST as PUBLISH } from './[id]/publish/route';
import { POST as ADD_CHART } from './[id]/charts/route';

let role: string | null;
let dataset: Record<string, unknown>;
let dashboard: Record<string, unknown>;
let charts: Record<string, unknown>[];
let fake: ReturnType<typeof makeFakeDb>;
let updateResult: unknown;

const req = (url: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://app.example.com${url}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const ctx = (id = DASHBOARD) => ({ params: Promise.resolve({ id }) });

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_dashboards':
      if (c.op === 'update') return { data: updateResult };
      return { data: dashboard };
    case 'noesis_charts':
      return { data: c.op === 'insert' ? chartRow() : charts };
    case 'noesis_datasets':
      return { data: c.filters.some(([k]) => k === 'in:id') ? [dataset] : dataset };
    case 'noesis_datasources':
      return { data: datasourceRow() };
    default:
      return { data: null };
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  dataset = datasetRow();
  dashboard = dashboardRow();
  charts = [chartRow()];
  updateResult = dashboardRow({ version: 4 });
  fake = makeFakeDb(replies);
  h.db = fake.db;
});

const writes = () => fake.calls.filter((c) => c.op !== 'select');

describe('dashboards CRUD', () => {
  it('guards origin and role', async () => {
    const cross = await POST(req('/api/v1/dashboards', 'POST', { workspaceId: WS, name: 'x' }, { origin: 'https://evil.com' }));
    expect(cross.status).toBe(403);
    expect(fake.calls).toHaveLength(0);
    role = 'viewer';
    const res = await POST(req('/api/v1/dashboards', 'POST', { workspaceId: WS, name: 'Sales' }));
    expect(res.status).toBe(403);
    expect(writes()).toHaveLength(0);
  });

  it('viewer can read; non-member gets 404 (no existence leak)', async () => {
    role = 'viewer';
    expect((await GET(req(`/api/v1/dashboards/${DASHBOARD}`, 'GET'), ctx())).status).toBe(200);
    role = null;
    expect((await GET(req(`/api/v1/dashboards/${DASHBOARD}`, 'GET'), ctx())).status).toBe(404);
  });

  it('PATCH 409 on stale version, 200 with the version guard otherwise', async () => {
    const stale = await PATCH(req(`/api/v1/dashboards/${DASHBOARD}`, 'PATCH', { version: 1, name: 'n' }), ctx());
    expect(stale.status).toBe(409);
    expect((await stale.json()).error.code).toBe('version_conflict');
    const ok = await PATCH(req(`/api/v1/dashboards/${DASHBOARD}`, 'PATCH', { version: 3, name: 'n' }), ctx());
    expect(ok.status).toBe(200);
    const upd = fake.calls.find((c) => c.op === 'update')!;
    expect(upd.filters).toContainEqual(['eq:version', 3]);
    expect(upd.values).toMatchObject({ version: 4, name: 'n' });
  });

  it('PATCH rejects filter targets that are not dimensions', async () => {
    const res = await PATCH(
      req(`/api/v1/dashboards/${DASHBOARD}`, 'PATCH', {
        version: 3,
        filters: [{ id: 'f', label: 'F', control: 'select', targets: [{ datasetId: dataset.id, field: 'nope' }] }],
      }),
      ctx(),
    );
    expect(res.status).toBe(400);
  });

  it('DELETE as editor', async () => {
    expect((await DELETE(req(`/api/v1/dashboards/${DASHBOARD}`, 'DELETE'), ctx())).status).toBe(204);
  });
});

describe('charts', () => {
  const body = {
    datasetId: datasetRow().id,
    title: 'Orders by region',
    type: 'bar',
    query: { datasetId: datasetRow().id, dimensions: [{ field: 'region' }], measures: ['orders'] },
    viz: {},
    position: { x: 0, y: 0, w: 6, h: 4 },
  };

  it('adds a chart validated against the dataset', async () => {
    expect((await ADD_CHART(req(`/api/v1/dashboards/${DASHBOARD}/charts`, 'POST', body), ctx())).status).toBe(201);
    const ins = fake.calls.find((c) => c.op === 'insert')!;
    expect(ins.values).toMatchObject({ workspace_id: WS, dashboard_id: DASHBOARD });
  });

  it('rejects unknown fields with unknown_field', async () => {
    const bad = { ...body, query: { ...body.query, measures: ['ghost'] } };
    const res = await ADD_CHART(req(`/api/v1/dashboards/${DASHBOARD}/charts`, 'POST', bad), ctx());
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('unknown_field');
    expect(writes()).toHaveLength(0);
  });

  it('rejects a tenant key in the query (strict)', async () => {
    const bad = { ...body, query: { ...body.query, tenant: 'acme' } };
    expect((await ADD_CHART(req(`/api/v1/dashboards/${DASHBOARD}/charts`, 'POST', bad), ctx())).status).toBe(400);
  });
});

describe('publish', () => {
  it('blocks without charts', async () => {
    charts = [];
    const res = await PUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/publish`, 'POST'), ctx());
    expect(res.status).toBe(409);
    const b = await res.json();
    expect(b.error.code).toBe('publish_blocked');
    expect(b.error.details[0].path).toBe('charts');
    expect(writes()).toHaveLength(0);
  });

  it('blocks non-embeddable datasets', async () => {
    dataset = datasetRow({ embeddable: false });
    const res = await PUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/publish`, 'POST'), ctx());
    expect(res.status).toBe(409);
    expect((await res.json()).error.details[0].path).toBe(`charts.${CHART}`);
  });

  it('viewers cannot publish', async () => {
    role = 'viewer';
    expect((await PUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/publish`, 'POST'), ctx())).status).toBe(403);
  });

  it('freezes published_spec when everything compiles', async () => {
    updateResult = dashboardRow({ status: 'published', published_at: '2026-12-02T00:00:00Z' });
    const res = await PUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/publish`, 'POST'), ctx());
    expect(res.status).toBe(200);
    const upd = fake.calls.find((c) => c.table === 'noesis_dashboards' && c.op === 'update')!;
    expect(upd.values).toMatchObject({ status: 'published', published_version: 3 });
    expect((upd.values as { published_spec: { charts: unknown[] } }).published_spec.charts).toHaveLength(1);
  });
});
