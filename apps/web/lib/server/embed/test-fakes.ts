import type { DbQuery, DbResult, EmbedDb } from './db';

/** Test-only fake of the service-role client, shaped like EmbedDb. */
export interface Call {
  table: string;
  op: 'select' | 'insert' | 'update' | 'upsert' | 'delete';
  values?: unknown;
  filters: [string, unknown][];
}
export interface Reply {
  data?: unknown;
  error?: { code?: string; message?: string } | null;
}

export function makeFakeDb(reply: (call: Call) => Reply): { db: EmbedDb; calls: Call[] } {
  const calls: Call[] = [];
  function builder(table: string): DbQuery {
    const call: Call = { table, op: 'select', filters: [] };
    const run = (): Promise<DbResult> => {
      calls.push(call);
      const r = reply(call);
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
    };
    const filter =
      (name: string) =>
      (col: string, v: unknown): DbQuery => {
        call.filters.push([`${name}:${col}`, v]);
        return b;
      };
    const b: DbQuery = {
      select: () => b,
      insert(values) {
        call.op = 'insert';
        call.values = values;
        return b;
      },
      update(values) {
        call.op = 'update';
        call.values = values;
        return b;
      },
      upsert(values) {
        call.op = 'upsert';
        call.values = values;
        return b;
      },
      delete() {
        call.op = 'delete';
        return b;
      },
      eq: filter('eq'),
      in: filter('in'),
      gt: filter('gt'),
      lt: filter('lt'),
      is: filter('is'),
      order: () => b,
      limit: () => b,
      maybeSingle: run,
      single: run,
      then: (ok, err) => run().then(ok, err),
    };
    return b;
  }
  return { db: { from: builder }, calls };
}

export const USER = '11111111-1111-4111-8111-111111111111';
export const WS = '22222222-2222-4222-8222-222222222222';
export const DATASET = '33333333-3333-4333-8333-333333333333';
export const DATASOURCE = '44444444-4444-4444-8444-444444444444';
export const DASHBOARD = '55555555-5555-4555-8555-555555555555';
export const CHART = '66666666-6666-4666-8666-666666666666';

export function datasetRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: DATASET,
    workspace_id: WS,
    datasource_id: DATASOURCE,
    name: 'Orders',
    source_kind: 'table',
    source_ref: JSON.stringify({ schema: 'public', table: 'noesis_demo_orders' }),
    tenant_column: 'tenant_id',
    tenant_column_type: 'string',
    dimensions: [{ name: 'region', label: 'Region', column: 'region', type: 'string' }],
    measures: [
      {
        name: 'orders',
        label: 'Orders',
        agg: 'count',
        column: null,
        format: { style: 'number', notation: 'indian', compact: false, decimals: 0 },
      },
    ],
    embeddable: true,
    cache_ttl_seconds: 600,
    version: 2,
    ...over,
  };
}

export function datasourceRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: DATASOURCE,
    workspace_id: WS,
    type: 'demo',
    status: 'active',
    config: {},
    config_version: 1,
    secret_ciphertext: null,
    secret_key_version: 1,
    ...over,
  };
}

export const chartSpecJson = {
  datasetId: DATASET,
  dimensions: [{ field: 'region' }],
  measures: ['orders'],
  filters: [],
  sort: [],
  limit: 500,
};

export function chartRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: CHART,
    dashboard_id: DASHBOARD,
    workspace_id: WS,
    dataset_id: DATASET,
    title: 'Orders by region',
    chart_type: 'bar',
    query_spec: chartSpecJson,
    viz_options: {
      stacked: false,
      horizontal: false,
      showLegend: true,
      valueFormat: { style: 'number', notation: 'indian', compact: false, decimals: 0 },
    },
    position: { x: 0, y: 0, w: 6, h: 4 },
    created_at: '2026-12-02T00:00:00Z',
    ...over,
  };
}

export function dashboardRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: DASHBOARD,
    workspace_id: WS,
    name: 'Sales',
    slug: 'sales',
    status: 'draft',
    version: 3,
    published_at: null,
    filters: [],
    published_version: null,
    ...over,
  };
}
