import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
} from '../../lib/server/embed/test-fakes';

const h = vi.hoisted(() => ({ db: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.db }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { GET as LIST, POST as CREATE } from '../../app/api/v1/dashboards/route';
import { DELETE, GET as GET_ONE, PATCH } from '../../app/api/v1/dashboards/[id]/route';
import { POST as ADD_CHART } from '../../app/api/v1/dashboards/[id]/charts/route';
import { DELETE as DEL_CHART, PATCH as PATCH_CHART } from '../../app/api/v1/dashboards/[id]/charts/[chartId]/route';
import { PUT as LAYOUT } from '../../app/api/v1/dashboards/[id]/layout/route';
import { POST as PUBLISH } from '../../app/api/v1/dashboards/[id]/publish/route';
import { POST as UNPUBLISH } from '../../app/api/v1/dashboards/[id]/unpublish/route';
import { dashboardsApi } from './resources';
import { installBridge } from './test-bridge';
import { configureEmbedEngine } from '../../lib/server/embed/engine';

let role: string | null;
let charts: Record<string, unknown>[];
let dashboard: Record<string, unknown>;

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_dashboards': {
      if (c.op === 'update') return { data: { ...dashboard, ...(c.values as object) } };
      if (c.op === 'insert') return { data: dashboard };
      const single = c.filters.some(([k]) => k === 'eq:id');
      return { data: single ? dashboard : [dashboard] };
    }
    case 'noesis_charts':
      return { data: c.op === 'select' ? charts : chartRow() };
    case 'noesis_datasets': {
      const many = c.filters.some(([k]) => k === 'in:id');
      return { data: many ? [datasetRow()] : datasetRow() };
    }
    case 'noesis_datasources':
      return { data: datasourceRow() };
    default:
      return { data: null };
  }
};

const chartBody = () => {
  const { id: _id, dashboard_id: _d, workspace_id: _w, created_at: _c, ...rest } = chartRow();
  void [_id, _d, _w, _c];
  return {
    datasetId: rest.dataset_id,
    title: rest.title,
    type: rest.chart_type,
    query: rest.query_spec,
    viz: rest.viz_options,
    position: rest.position,
  };
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  charts = [chartRow()];
  dashboard = dashboardRow();
  h.db = makeFakeDb(replies).db;
  installBridge([
    { method: 'GET', path: '/api/v1/dashboards', handler: LIST },
    { method: 'POST', path: '/api/v1/dashboards', handler: CREATE },
    { method: 'GET', path: '/api/v1/dashboards/:id', handler: GET_ONE },
    { method: 'PATCH', path: '/api/v1/dashboards/:id', handler: PATCH },
    { method: 'DELETE', path: '/api/v1/dashboards/:id', handler: DELETE },
    { method: 'POST', path: '/api/v1/dashboards/:id/charts', handler: ADD_CHART },
    { method: 'PATCH', path: '/api/v1/dashboards/:id/charts/:chartId', handler: PATCH_CHART },
    { method: 'DELETE', path: '/api/v1/dashboards/:id/charts/:chartId', handler: DEL_CHART },
    { method: 'PUT', path: '/api/v1/dashboards/:id/layout', handler: LAYOUT },
    { method: 'POST', path: '/api/v1/dashboards/:id/publish', handler: PUBLISH },
    { method: 'POST', path: '/api/v1/dashboards/:id/unpublish', handler: UNPUBLISH },
  ]);
});
afterEach(() => vi.unstubAllGlobals());

describe('console <-> dashboards routes', () => {
  it('list parses as list items; get parses as a full Dashboard with charts and filters', async () => {
    const list = await dashboardsApi.list(WS);
    expect(list).toMatchObject({ ok: true, data: [{ id: DASHBOARD, slug: 'sales', status: 'draft', version: 3 }] });
    const one = await dashboardsApi.get(DASHBOARD);
    expect(one).toMatchObject({ ok: true, data: { id: DASHBOARD, filters: [], charts: [{ id: CHART }] } });
  });

  it('viewers can read', async () => {
    role = 'viewer';
    expect((await dashboardsApi.list(WS)).ok).toBe(true);
    expect((await dashboardsApi.get(DASHBOARD)).ok).toBe(true);
  });

  it('create returns at least {id}', async () => {
    const r = await dashboardsApi.create({ workspaceId: WS, name: 'Sales' });
    expect(r).toMatchObject({ ok: true, status: 201, data: { id: DASHBOARD } });
  });

  it('update, chart mutations, layout and delete succeed', async () => {
    expect(await dashboardsApi.update(DASHBOARD, { name: 'New', version: 3 })).toMatchObject({ ok: true });
    expect(await dashboardsApi.addChart(DASHBOARD, chartBody())).toMatchObject({ ok: true, status: 201 });
    expect(await dashboardsApi.updateChart(DASHBOARD, CHART, chartBody())).toMatchObject({ ok: true });
    expect(
      await dashboardsApi.layout(DASHBOARD, { items: [{ id: CHART, position: { x: 0, y: 0, w: 6, h: 4 } }] }),
    ).toMatchObject({ ok: true });
    expect(await dashboardsApi.removeChart(DASHBOARD, CHART)).toMatchObject({ ok: true, status: 200 });
    expect(await dashboardsApi.remove(DASHBOARD)).toMatchObject({ ok: true, status: 204 });
  });

  it('publish and unpublish with an empty JSON body pass the guard', async () => {
    expect(await dashboardsApi.publish(DASHBOARD)).toMatchObject({ ok: true, status: 200 });
    expect(await dashboardsApi.unpublish(DASHBOARD)).toMatchObject({ ok: true, status: 200 });
  });

  it('publish_blocked carries details', async () => {
    charts = [];
    const r = await dashboardsApi.publish(DASHBOARD);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('publish_blocked');
      expect(r.error.details).toEqual([{ path: 'charts', message: 'Add at least one chart' }]);
    }
  });

  it('version conflicts are typed', async () => {
    const r = await dashboardsApi.update(DASHBOARD, { name: 'x', version: 1 });
    expect(r).toMatchObject({ ok: false, error: { code: 'version_conflict' } });
  });
});

beforeEach(() =>
  configureEmbedEngine({
    getConnector: async () => ({ dialect: 'postgres', execute: async () => ({ columns: [], rows: [], truncated: false }) }),
    columnTypes: async () => new Map([['tenant_id', 'text']]),
  }),
);
