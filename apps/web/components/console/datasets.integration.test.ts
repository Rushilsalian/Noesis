import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHART,
  DATASET,
  DATASOURCE,
  USER,
  WS,
  chartRow,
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
import { GET as LIST, POST as CREATE } from '../../app/api/v1/datasets/route';
import { DELETE, GET as GET_ONE, PATCH } from '../../app/api/v1/datasets/[id]/route';
import { GET as TENANTS } from '../../app/api/v1/datasets/[id]/tenants/route';
import { describeError } from './api';
import { datasetsApi } from './resources';
import { installBridge } from './test-bridge';
import { loadEditor } from './dataset-editor';
import { createMemoryStore } from '../../lib/server/rate-limit/memory-store';
import { setLimitStore } from '../../lib/server/rate-limit';

let role: string | null;
let bridge: ReturnType<typeof installBridge>;
let chartsUsingDataset: unknown[];
const execute = vi.fn();

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: role ? { role } : null };
    case 'noesis_datasources':
      return { data: datasourceRow() };
    case 'noesis_datasets': {
      if (c.op !== 'select') return { data: datasetRow({ version: 3 }) };
      const single = c.filters.some(([k]) => k === 'eq:id');
      return { data: single ? datasetRow() : [datasetRow()] };
    }
    case 'noesis_charts':
      return { data: chartsUsingDataset };
    default:
      return { data: [] };
  }
};

const createBody = {
  workspaceId: WS,
  datasourceId: DATASOURCE,
  name: 'Orders',
  source: { schema: 'public', table: 'noesis_demo_orders' },
  dimensions: [{ name: 'region', label: 'Region', column: 'region', type: 'string' }],
  measures: [{ name: 'orders', label: 'Orders', agg: 'count', column: null }],
  tenantColumn: 'tenant_id',
  tenantColumnType: 'string',
  embeddable: true,
  cacheTtlSeconds: 600,
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  chartsUsingDataset = [];
  execute.mockResolvedValue({ columns: ['tenant_id'], rows: [['acme'], ['globex']], truncated: false });
  configureEmbedEngine({
    getConnector: async () => ({ dialect: 'postgres', execute }),
    verifySource: () => Promise.resolve({ ok: true }),
  });
  h.db = makeFakeDb(replies).db;
  bridge = installBridge([
    { method: 'GET', path: '/api/v1/datasets', handler: LIST },
    { method: 'POST', path: '/api/v1/datasets', handler: CREATE },
    { method: 'GET', path: '/api/v1/datasets/:id', handler: GET_ONE },
    { method: 'PATCH', path: '/api/v1/datasets/:id', handler: PATCH },
    { method: 'DELETE', path: '/api/v1/datasets/:id', handler: DELETE },
    { method: 'GET', path: '/api/v1/datasets/:id/tenants', handler: TENANTS },
  ]);
});
afterEach(() => vi.unstubAllGlobals());

describe('console <-> datasets routes', () => {
  it('list and get parse as Dataset', async () => {
    const list = await datasetsApi.list(WS);
    expect(list.ok && list.data).toHaveLength(1);
    expect(await datasetsApi.get(DATASET)).toMatchObject({ ok: true, data: { id: DATASET, version: 2 } });
  });

  it('viewers can read', async () => {
    role = 'viewer';
    expect((await datasetsApi.list(WS)).ok).toBe(true);
    expect((await datasetsApi.get(DATASET)).ok).toBe(true);
  });

  it('create and update return the full Dataset', async () => {
    expect(await datasetsApi.create(createBody)).toMatchObject({ ok: true, status: 201 });
    const upd = await datasetsApi.update(DATASET, { version: 2, name: 'Renamed' });
    expect(upd).toMatchObject({ ok: true, data: { id: DATASET } });
  });

  it('viewers open the dataset editor without touching editor-only datasource routes', async () => {
    role = 'viewer';
    const r = await loadEditor({ slug: 's', workspaceId: WS, editable: false, datasetId: DATASET });
    expect(r).toMatchObject({ ok: true, data: { dataset: { id: DATASET }, datasource: null } });
    expect(bridge.requests.some((q) => q.url.includes('/datasources/'))).toBe(false);
  });

  it('remove returns 204', async () => {
    expect(await datasetsApi.remove(DATASET)).toMatchObject({ ok: true, status: 204 });
  });

  it('in_use carries the chart ids in details', async () => {
    chartsUsingDataset = [{ id: CHART, query_spec: chartRow().query_spec }];
    const r = await datasetsApi.update(DATASET, { version: 2, dimensions: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('in_use');
      expect(r.error.details?.map((d) => d.path)).toContain(`charts.${CHART}`);
      expect(describeError(r.error)).toContain(CHART);
    }
  });

  it('tenants returns values for editors and a typed forbidden for viewers', async () => {
    expect(await datasetsApi.tenants(DATASET)).toMatchObject({ ok: true, data: ['acme', 'globex'] });
    role = 'viewer';
    expect(await datasetsApi.tenants(DATASET)).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });
});

beforeEach(() => setLimitStore(createMemoryStore()));
