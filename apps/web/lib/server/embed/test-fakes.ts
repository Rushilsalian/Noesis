import type { Db } from '../db';

/** Test-only fake of the service-role client; structural, cast to the typed `Db` at the edge. */
export interface Call {
  table: string;
  op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' | 'rpc';
  values?: unknown;
  filters: [string, unknown][];
}
export interface Reply {
  data?: unknown;
  error?: { code?: string; message?: string } | null;
  count?: number | null;
}

interface FakeResult {
  data: unknown;
  error: { code?: string; message?: string } | null;
  count: number | null;
}
interface FakeQuery extends PromiseLike<FakeResult> {
  select(...a: unknown[]): FakeQuery;
  insert(values: unknown): FakeQuery;
  update(values: unknown): FakeQuery;
  upsert(values: unknown, opts?: unknown): FakeQuery;
  delete(): FakeQuery;
  eq(col: string, v: unknown): FakeQuery;
  neq(col: string, v: unknown): FakeQuery;
  in(col: string, v: unknown): FakeQuery;
  gt(col: string, v: unknown): FakeQuery;
  gte(col: string, v: unknown): FakeQuery;
  lt(col: string, v: unknown): FakeQuery;
  lte(col: string, v: unknown): FakeQuery;
  is(col: string, v: unknown): FakeQuery;
  order(...a: unknown[]): FakeQuery;
  limit(n: number): FakeQuery;
  range(from: number, to: number): FakeQuery;
  maybeSingle(): PromiseLike<FakeResult>;
  single(): PromiseLike<FakeResult>;
}

export function makeFakeDb(reply: (call: Call) => Reply): { db: Db; calls: Call[] } {
  const calls: Call[] = [];
  function builder(table: string, op: Call['op'] = 'select', values?: unknown): FakeQuery {
    const call: Call = { table, op, filters: [], ...(values === undefined ? {} : { values }) };
    const run = (): Promise<FakeResult> => {
      calls.push(call);
      const r = reply(call);
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null, count: r.count ?? null });
    };
    const filter =
      (name: string) =>
      (col: string, v: unknown): FakeQuery => {
        call.filters.push([`${name}:${col}`, v]);
        return b;
      };
    const b: FakeQuery = {
      select: () => b,
      insert(v) {
        call.op = 'insert';
        call.values = v;
        return b;
      },
      update(v) {
        call.op = 'update';
        call.values = v;
        return b;
      },
      upsert(v) {
        call.op = 'upsert';
        call.values = v;
        return b;
      },
      delete() {
        call.op = 'delete';
        return b;
      },
      eq: filter('eq'),
      neq: filter('neq'),
      in: filter('in'),
      gt: filter('gt'),
      gte: filter('gte'),
      lt: filter('lt'),
      lte: filter('lte'),
      is: filter('is'),
      order: () => b,
      limit: () => b,
      range: (from, to) => {
        call.filters.push(['range', [from, to]]);
        return b;
      },
      maybeSingle: run,
      single: run,
      then: (ok, err) => run().then(ok, err),
    };
    return b;
  }
  const fake = {
    from: (table: string) => builder(table),
    rpc: (fn: string, args: unknown) => builder(fn, 'rpc', args),
  };
  return { db: fake as unknown as Db, calls };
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
