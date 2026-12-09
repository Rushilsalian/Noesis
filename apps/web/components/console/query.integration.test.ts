import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DATASET,
  USER,
  WS,
  chartRow,
  chartSpecJson,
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

import { configureEmbedEngine } from '../../lib/server/embed/engine';
import { POST as PREVIEW } from '../../app/api/v1/query/preview/route';
import { POST as CHART_Q } from '../../app/api/v1/query/chart/route';
import { queryApi } from './resources';
import { installBridge } from './test-bridge';
import { createMemoryStore } from '../../lib/server/rate-limit/memory-store';
import { setLimitStore } from '../../lib/server/rate-limit';

let role: string | null;
const execute = vi.fn();

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_charts':
      return { data: chartRow() };
    case 'noesis_dashboards':
      return { data: dashboardRow() };
    case 'noesis_datasets':
      return { data: datasetRow() };
    case 'noesis_datasources':
      return { data: datasourceRow() };
    default:
      return { data: null };
  }
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  h.db = makeFakeDb(replies).db;
  execute.mockResolvedValue({ columns: ['region', 'orders'], rows: [['West', 5]], truncated: false });
  configureEmbedEngine({ getConnector: async () => ({ dialect: 'postgres', execute }) });
  installBridge([
    { method: 'POST', path: '/api/v1/query/preview', handler: PREVIEW },
    { method: 'POST', path: '/api/v1/query/chart', handler: CHART_Q },
  ]);
});
afterEach(() => vi.unstubAllGlobals());

describe('console <-> query routes', () => {
  it('preview parses as QueryResult for a tenant value and for all tenants', async () => {
    const body = { workspaceId: WS, query: chartSpecJson, previewTenant: { mode: 'value', value: 'acme' } };
    const r = await queryApi.preview(body);
    expect(r).toMatchObject({ ok: true, data: { rowCount: 1, rows: [['West', 5]] } });
    const all = await queryApi.preview({ ...body, previewTenant: { mode: 'all' } });
    expect(all.ok).toBe(true);
  });

  it('chart parses as QueryResult for viewers', async () => {
    role = 'viewer';
    const r = await queryApi.chart({ chartId: CHART, previewTenant: { mode: 'value', value: 'globex' } });
    expect(r).toMatchObject({ ok: true, data: { cache: 'miss' } });
  });

  it('typed errors reach the console parser', async () => {
    role = 'viewer';
    const r = await queryApi.preview({
      workspaceId: WS,
      query: { ...chartSpecJson, datasetId: DATASET },
      previewTenant: { mode: 'all' },
    });
    expect(r).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });
});

beforeEach(() => setLimitStore(createMemoryStore()));
