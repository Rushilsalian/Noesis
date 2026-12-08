import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DASHBOARD,
  USER,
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
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { GET, PATCH } from './[id]/route';
import { PUT as LAYOUT } from './[id]/layout/route';
import { POST as PUBLISH } from './[id]/publish/route';
import { POST as UNPUBLISH } from './[id]/unpublish/route';
import { POST as ADD_CHART } from './[id]/charts/route';
import { DELETE as DEL_CHART, PATCH as PATCH_CHART } from './[id]/charts/[chartId]/route';
import { configureEmbedEngine } from '../../../../lib/server/embed/engine';

/** A tiny stateful backend: the dashboard version only moves through guarded updates. */
let version: number;
let status: string;
let charts: Record<string, unknown>[];
let role: string | null;
/** Number of upcoming guarded dashboard updates that lose the race (as if another writer won). */
let loseNext: number;
let fake: ReturnType<typeof makeFakeDb>;

const dash = () => dashboardRow({ version, status });

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_dashboards': {
      if (c.op === 'update') {
        const guard = c.filters.find(([k]) => k === 'eq:version')?.[1];
        if (loseNext > 0) {
          loseNext -= 1;
          version += 1; // the winner of the race
          return { data: null };
        }
        if (guard !== version) return { data: null };
        const v = c.values as { version: number; status?: string };
        version = v.version;
        if (v.status) status = v.status;
        return { data: dash() };
      }
      return { data: dash() };
    }
    case 'noesis_charts':
      return { data: c.op === 'insert' || c.op === 'update' ? chartRow() : charts };
    case 'noesis_datasets':
      return { data: c.filters.some(([k]) => k === 'in:id') ? [datasetRow()] : datasetRow() };
    case 'noesis_datasources':
      return { data: datasourceRow() };
    default:
      return { data: null };
  }
};

const req = (url: string, method: string, body?: unknown) =>
  new Request(`https://app.example.com${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const ctx = () => ({ params: Promise.resolve({ id: DASHBOARD }) });
const chartCtx = () => ({ params: Promise.resolve({ id: DASHBOARD, chartId: CHART }) });
const layout = (body: unknown) => LAYOUT(req(`/api/v1/dashboards/${DASHBOARD}/layout`, 'PUT', body), ctx());
const items = [{ id: CHART, position: { x: 1, y: 2, w: 6, h: 4 } }];

const chartBody = {
  datasetId: datasetRow().id,
  title: 'Orders by region',
  type: 'bar',
  query: { datasetId: datasetRow().id, dimensions: [{ field: 'region' }], measures: ['orders'] },
  viz: {},
  position: { x: 0, y: 0, w: 6, h: 4 },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  version = 3;
  status = 'draft';
  loseNext = 0;
  charts = [chartRow()];
  fake = makeFakeDb(replies);
  h.db = fake.db;
});

describe('PUT /layout', () => {
  it('returns { updated, version } and advances the dashboard version', async () => {
    const res = await layout({ items });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ updated: 1, version: 4 });
    expect(version).toBe(4);
  });

  it('writes position-only UPDATEs scoped to this dashboard and workspace (no upsert)', async () => {
    await layout({ items });
    const charts = fake.calls.filter((c) => c.table === 'noesis_charts' && c.op !== 'select');
    expect(charts.every((c) => c.op === 'update')).toBe(true);
    expect(charts).toHaveLength(1);
    expect(Object.keys(charts[0]!.values as object).sort()).toEqual(['position', 'updated_at']);
    expect(charts[0]!.values).toMatchObject({ position: items[0]!.position });
    const keys = charts[0]!.filters.map(([k]) => k);
    expect(keys).toEqual(expect.arrayContaining(['eq:id', 'eq:dashboard_id', 'eq:workspace_id']));
  });

  it('never inserts, so a chart deleted mid-flight is not recreated', async () => {
    // The chart exists at read time; the position UPDATE then matches no row (deleted meanwhile).
    await layout({ items });
    expect(fake.calls.some((c) => c.table === 'noesis_charts' && (c.op === 'insert' || c.op === 'upsert'))).toBe(false);
  });

  it('layout followed by PATCH dashboard with the returned version succeeds (no self-inflicted 409)', async () => {
    const saved = await (await layout({ items })).json();
    const res = await PATCH(
      req(`/api/v1/dashboards/${DASHBOARD}`, 'PATCH', { version: saved.version, name: 'Renamed' }),
      ctx(),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).version).toBe(5);
    // and a client still holding the pre-layout version is rejected
    const stale = await PATCH(req(`/api/v1/dashboards/${DASHBOARD}`, 'PATCH', { version: 3, name: 'x' }), ctx());
    expect(stale.status).toBe(409);
  });

  it('409 when the optional version does not match, with no writes', async () => {
    const res = await layout({ items, version: 2 });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('version_conflict');
    expect(fake.calls.filter((c) => c.op !== 'select')).toHaveLength(0);
  });

  it('a lost version race is a 409 before any position is written', async () => {
    loseNext = 1;
    const res = await layout({ items });
    expect(res.status).toBe(409);
    expect(fake.calls.filter((c) => c.table === 'noesis_charts' && c.op !== 'select')).toHaveLength(0);
  });

  it('rejects unknown chart ids', async () => {
    const res = await layout({ items: [{ id: '77777777-7777-4777-8777-777777777777', position: items[0]!.position }] });
    expect(res.status).toBe(400);
  });

  it('viewers get 403', async () => {
    role = 'viewer';
    expect((await layout({ items })).status).toBe(403);
  });
});

describe('chart mutations return the new dashboard version', () => {
  it('POST /charts', async () => {
    const res = await ADD_CHART(req(`/api/v1/dashboards/${DASHBOARD}/charts`, 'POST', chartBody), ctx());
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({ id: CHART, version: 4 });
  });

  it('PATCH /charts/:chartId keeps the chart fields and adds version', async () => {
    const res = await PATCH_CHART(req(`/api/v1/dashboards/${DASHBOARD}/charts/${CHART}`, 'PATCH', chartBody), chartCtx());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: CHART, title: 'Orders by region', version: 4 });
  });

  it('DELETE /charts/:chartId returns { version }', async () => {
    const res = await DEL_CHART(req(`/api/v1/dashboards/${DASHBOARD}/charts/${CHART}`, 'DELETE'), chartCtx());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ version: 4 });
  });

  it('a lost bump race is retried against the current version, not dropped', async () => {
    loseNext = 1; // someone else bumps 3 -> 4 first; ours must land on 5
    const res = await PATCH_CHART(req(`/api/v1/dashboards/${DASHBOARD}/charts/${CHART}`, 'PATCH', chartBody), chartCtx());
    expect(res.status).toBe(200);
    expect((await res.json()).version).toBe(5);
    expect(version).toBe(5);
  });

  it('a bump that keeps failing is an error, not a silent success', async () => {
    loseNext = 99;
    const res = await DEL_CHART(req(`/api/v1/dashboards/${DASHBOARD}/charts/${CHART}`, 'DELETE'), chartCtx());
    expect(res.status).toBe(500);
  });
});

describe('publish and unpublish are version guarded', () => {
  it('publish bumps the version and is guarded on the validated one', async () => {
    const res = await PUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/publish`, 'POST'), ctx());
    expect(res.status).toBe(200);
    const upd = fake.calls.find((c) => c.table === 'noesis_dashboards' && c.op === 'update')!;
    expect(upd.filters).toContainEqual(['eq:version', 3]);
    expect(upd.values).toMatchObject({ version: 4, published_version: 3, status: 'published' });
  });

  it('publish racing an edit is a 409 and publishes nothing', async () => {
    loseNext = 1;
    const res = await PUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/publish`, 'POST'), ctx());
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('version_conflict');
    expect(status).toBe('draft');
    expect(fake.calls.filter((c) => c.table === 'noesis_audit_log')).toHaveLength(0);
  });

  it('unpublish bumps the version and is guarded', async () => {
    status = 'published';
    const res = await UNPUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/unpublish`, 'POST'), ctx());
    expect(res.status).toBe(200);
    const upd = fake.calls.find((c) => c.table === 'noesis_dashboards' && c.op === 'update')!;
    expect(upd.filters).toContainEqual(['eq:version', 3]);
    expect(upd.values).toMatchObject({ version: 4, status: 'draft', published_spec: null });
  });

  it('unpublish racing an edit is a 409', async () => {
    loseNext = 1;
    const res = await UNPUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/unpublish`, 'POST'), ctx());
    expect(res.status).toBe(409);
  });

  it('viewers cannot unpublish', async () => {
    role = 'viewer';
    expect((await UNPUBLISH(req(`/api/v1/dashboards/${DASHBOARD}/unpublish`, 'POST'), ctx())).status).toBe(403);
  });
});

describe('unparseable chart rows', () => {
  it('GET is an internal error, never a dashboard that silently lost a chart', async () => {
    charts = [chartRow(), { id: 'not-a-chart' }];
    const res = await GET(req(`/api/v1/dashboards/${DASHBOARD}`, 'GET'), ctx());
    expect(res.status).toBe(500);
    const logged = vi.mocked(console.error).mock.calls.flat().join('\n');
    expect(logged).toContain('unparseable_chart_rows');
    expect(logged).toContain('"count":1');
  });
});

describe('membership lookup failures', () => {
  it('a database error while checking membership is a 500, not 404', async () => {
    fake = makeFakeDb((c) => (c.table === 'noesis_workspace_members' ? { error: { code: 'XX000' } } : replies(c)));
    h.db = fake.db;
    expect((await GET(req(`/api/v1/dashboards/${DASHBOARD}`, 'GET'), ctx())).status).toBe(500);
  });
});

beforeEach(() =>
  configureEmbedEngine({
    getConnector: async () => ({ dialect: 'postgres', execute: async () => ({ columns: [], rows: [], truncated: false }) }),
    columnTypes: async () => new Map([['tenant_id', 'text']]),
  }),
);
