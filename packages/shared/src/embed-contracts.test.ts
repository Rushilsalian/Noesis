import { describe, expect, it } from 'vitest';
import {
  ApiErrorCode,
  ChartSpec,
  ColumnName,
  CreateChartRequest,
  CreateDatasetRequest,
  CreateDatasourceRequest,
  Dataset,
  DatasourceConfig,
  DatasourceSummary,
  DEFAULT_NUMBER_FORMAT,
  EMBED_ERRORS,
  FieldName,
  Host,
  NumberFormat,
  PreviewQueryRequest,
  QuerySpec,
  TableRef,
  UpdateDashboardRequest,
  validateQuerySpecAgainstDataset,
} from './index';

const U = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('identifiers', () => {
  it.each(['a', 'order_total', 'a1_b2', 'x'.repeat(63)])('FieldName accepts %s', (s) => {
    expect(FieldName.safeParse(s).success).toBe(true);
  });
  it.each(['', 'A', '1a', 'a;drop', '"x"', 'a.b', 'a b', 'é', 'x'.repeat(64), 'a-b', 'a\u0000'])(
    'FieldName rejects %j',
    (s) => {
      expect(FieldName.safeParse(s).success).toBe(false);
    },
  );
  it.each(['Orders', '_x', 'a$b', 'x'.repeat(128)])('ColumnName accepts %s', (s) => {
    expect(ColumnName.safeParse(s).success).toBe(true);
  });
  it.each(['', '1a', 'a.b', 'a b', '"a"', '[a]', '`a`', 'a;--', 'é', 'x'.repeat(129), '$a', 'a\n'])(
    'ColumnName rejects %j',
    (s) => {
      expect(ColumnName.safeParse(s).success).toBe(false);
    },
  );
  it('TableRef is an object, not a dotted string, and strict', () => {
    expect(TableRef.safeParse({ schema: 'public', table: 'orders' }).success).toBe(true);
    expect(TableRef.safeParse('public.orders').success).toBe(false);
    expect(TableRef.safeParse({ schema: 'public', table: 'a.b' }).success).toBe(false);
    expect(TableRef.safeParse({ schema: 'public', table: 'o', extra: 1 }).success).toBe(false);
  });
});

describe('datasource', () => {
  const pg = {
    type: 'postgres',
    host: 'db.example.com',
    port: 5432,
    database: 'app',
    user: 'ro',
    ssl: { mode: 'require' },
  };
  it('accepts each type', () => {
    expect(DatasourceConfig.safeParse(pg).success).toBe(true);
    expect(DatasourceConfig.safeParse({ ...pg, type: 'mysql' }).success).toBe(true);
    expect(
      DatasourceConfig.safeParse({
        type: 'mssql',
        host: '10.0.0.1',
        port: 1433,
        database: 'd',
        user: 'u',
        trustServerCertificate: false,
      }).success,
    ).toBe(true);
    expect(DatasourceConfig.safeParse({ type: 'demo' }).success).toBe(true);
  });
  it('rejects bad ports, extra keys and bad ssl', () => {
    expect(DatasourceConfig.safeParse({ ...pg, port: 0 }).success).toBe(false);
    expect(DatasourceConfig.safeParse({ ...pg, port: 70000 }).success).toBe(false);
    expect(DatasourceConfig.safeParse({ ...pg, password: 'x' }).success).toBe(false);
    expect(DatasourceConfig.safeParse({ type: 'demo', host: 'x' }).success).toBe(false);
    expect(DatasourceConfig.safeParse({ ...pg, ssl: { mode: 'disable' } }).success).toBe(false);
    expect(
      DatasourceConfig.safeParse({ ...pg, ssl: { mode: 'require', caPem: 'x'.repeat(16385) } }).success,
    ).toBe(false);
  });
  it.each(['https://x.com', 'x.com/path', 'u@x.com', 'x .com', '', 'x'.repeat(254), 'x.com?a=1'])(
    'Host rejects %j',
    (h) => {
      expect(Host.safeParse(h).success).toBe(false);
    },
  );
  it.each(['db.example.com', '203.0.113.7', '2001:db8::1'])('Host accepts %s', (h) => {
    expect(Host.safeParse(h).success).toBe(true);
  });
  it('create requires a password except for demo', () => {
    const base = { workspaceId: U(1), name: 'n' };
    expect(CreateDatasourceRequest.safeParse({ ...base, config: pg }).success).toBe(false);
    expect(
      CreateDatasourceRequest.safeParse({ ...base, config: pg, secret: { password: 'p' } }).success,
    ).toBe(true);
    expect(CreateDatasourceRequest.safeParse({ ...base, config: { type: 'demo' } }).success).toBe(true);
    expect(
      CreateDatasourceRequest.safeParse({
        ...base,
        config: { type: 'demo' },
        secret: { password: 'p' },
      }).success,
    ).toBe(false);
    expect(
      CreateDatasourceRequest.safeParse({ ...base, config: pg, secret: { password: '' } }).success,
    ).toBe(false);
  });
  it('summary rejects a secret field', () => {
    const r = DatasourceSummary.safeParse({
      id: U(1),
      workspaceId: U(2),
      name: 'n',
      config: pg,
      status: 'active',
      lastTestedAt: null,
      lastErrorCode: null,
      hasSecret: true,
      configVersion: 1,
      secret: { password: 'leak' },
    });
    expect(r.success).toBe(false);
  });
});

type DimType = 'string' | 'number' | 'date' | 'datetime' | 'boolean';
const dim = (name: string, type: DimType = 'string') => ({ name, label: name, column: name, type });
const meas = (name: string) => ({
  name,
  label: name,
  agg: 'sum' as const,
  column: 'amount',
  format: DEFAULT_NUMBER_FORMAT,
});
const dataset = {
  id: U(10),
  workspaceId: U(1),
  datasourceId: U(2),
  name: 'Orders',
  source: { schema: 'public', table: 'orders' },
  dimensions: [dim('city'), dim('order_date', 'date'), dim('qty', 'number')],
  measures: [meas('revenue')],
  tenantColumn: 'tenant_id',
  tenantColumnType: 'string' as const,
  embeddable: true,
  cacheTtlSeconds: 600,
  version: 1,
};

describe('dataset', () => {
  it('accepts a valid dataset and defaults cacheTtl', () => {
    expect(Dataset.safeParse(dataset).success).toBe(true);
    const rest: Record<string, unknown> = { ...dataset };
    delete rest.cacheTtlSeconds;
    const r = Dataset.safeParse(rest);
    expect(r.success && r.data.cacheTtlSeconds).toBe(600);
  });
  it('rejects duplicate names across dimensions and measures', () => {
    expect(Dataset.safeParse({ ...dataset, measures: [meas('city')] }).success).toBe(false);
  });
  it('embeddable requires tenant column and type', () => {
    expect(
      Dataset.safeParse({ ...dataset, tenantColumn: null, tenantColumnType: null }).success,
    ).toBe(false);
    expect(
      Dataset.safeParse({ ...dataset, embeddable: false, tenantColumn: null, tenantColumnType: null })
        .success,
    ).toBe(true);
    expect(Dataset.safeParse({ ...dataset, embeddable: false, tenantColumnType: null }).success).toBe(
      false,
    );
  });
  it('count may have null column; other aggs may not', () => {
    const count = { ...meas('n'), agg: 'count' as const, column: null };
    expect(Dataset.safeParse({ ...dataset, measures: [count] }).success).toBe(true);
    expect(Dataset.safeParse({ ...dataset, measures: [{ ...count, agg: 'sum' }] }).success).toBe(false);
  });
  it('rejects malicious identifiers and any source kind input', () => {
    expect(
      Dataset.safeParse({ ...dataset, source: { schema: 'public', table: 'o;drop table x' } }).success,
    ).toBe(false);
    expect(Dataset.safeParse({ ...dataset, tenantColumn: 'a"b' }).success).toBe(false);
    expect(
      Dataset.safeParse({ ...dataset, dimensions: [{ ...dim('x'), column: 'a.b' }] }).success,
    ).toBe(false);
    const create: Record<string, unknown> = { ...dataset };
    delete create.id;
    delete create.version;
    expect(CreateDatasetRequest.safeParse(create).success).toBe(true);
    expect(CreateDatasetRequest.safeParse({ ...create, sourceKind: 'sql' }).success).toBe(false);
  });
  it('enforces size limits', () => {
    const many = Array.from({ length: 101 }, (_, i) => dim(`d${i}`));
    expect(Dataset.safeParse({ ...dataset, dimensions: many }).success).toBe(false);
    expect(Dataset.safeParse({ ...dataset, cacheTtlSeconds: 86401 }).success).toBe(false);
  });
});

describe('QuerySpec', () => {
  const q = { datasetId: U(10), dimensions: [{ field: 'city' }], measures: ['revenue'] };
  it('applies defaults', () => {
    const r = QuerySpec.parse(q);
    expect(r.limit).toBe(500);
    expect(r.filters).toEqual([]);
  });
  it('has no tenant field: extra keys are rejected', () => {
    expect(QuerySpec.safeParse({ ...q, tenant: 'acme' }).success).toBe(false);
    expect(QuerySpec.safeParse({ ...q, tenantId: 'acme' }).success).toBe(false);
    expect(
      QuerySpec.safeParse({ ...q, filters: [{ field: 'city', op: 'eq', value: 'x', tenant: 'a' }] })
        .success,
    ).toBe(false);
  });
  it('needs at least one dimension or measure', () => {
    expect(QuerySpec.safeParse({ datasetId: U(10) }).success).toBe(false);
  });
  it('enforces limits', () => {
    expect(QuerySpec.safeParse({ ...q, limit: 5001 }).success).toBe(false);
    expect(QuerySpec.safeParse({ ...q, limit: 0 }).success).toBe(false);
    expect(QuerySpec.safeParse({ ...q, measures: Array(7).fill('revenue') }).success).toBe(false);
    expect(
      QuerySpec.safeParse({ ...q, dimensions: Array(4).fill({ field: 'city' }) }).success,
    ).toBe(false);
  });
  it.each(['a;drop', '"x"', 'a.b', 'é', 'x'.repeat(200)])('rejects field name %j everywhere', (f) => {
    expect(QuerySpec.safeParse({ ...q, dimensions: [{ field: f }] }).success).toBe(false);
    expect(QuerySpec.safeParse({ ...q, measures: [f] }).success).toBe(false);
    expect(QuerySpec.safeParse({ ...q, sort: [{ field: f, dir: 'asc' }] }).success).toBe(false);
    expect(QuerySpec.safeParse({ ...q, filters: [{ field: f, op: 'is_null' }] }).success).toBe(false);
  });
  it('rejects bad grain, op and dir', () => {
    expect(
      QuerySpec.safeParse({ ...q, dimensions: [{ field: 'city', grain: 'hour' }] }).success,
    ).toBe(false);
    expect(
      QuerySpec.safeParse({ ...q, filters: [{ field: 'city', op: 'like', value: 'x' }] }).success,
    ).toBe(false);
    expect(
      QuerySpec.safeParse({ ...q, sort: [{ field: 'city', dir: 'asc; drop' }] }).success,
    ).toBe(false);
  });
  it('keeps hostile values as plain data', () => {
    const v = "' or 1=1--";
    const r = QuerySpec.parse({ ...q, filters: [{ field: 'city', op: 'eq', value: v }] });
    expect(r.filters[0]).toEqual({ field: 'city', op: 'eq', value: v });
    expect(
      QuerySpec.safeParse({ ...q, filters: [{ field: 'city', op: 'eq', value: 'x'.repeat(501) }] })
        .success,
    ).toBe(false);
    expect(
      QuerySpec.safeParse({
        ...q,
        filters: [{ field: 'city', op: 'eq', value: Number.POSITIVE_INFINITY }],
      }).success,
    ).toBe(false);
  });
  it('filter shapes', () => {
    const ok = (f: unknown): boolean => QuerySpec.safeParse({ ...q, filters: [f] }).success;
    expect(ok({ field: 'qty', op: 'between', from: 1, to: 5 })).toBe(true);
    expect(ok({ field: 'order_date', op: 'gte', value: '2026-01-01' })).toBe(true);
    expect(ok({ field: 'order_date', op: 'gte', value: 'yesterday' })).toBe(false);
    expect(ok({ field: 'city', op: 'in', values: [] })).toBe(false);
    expect(ok({ field: 'city', op: 'in', values: Array(101).fill('a') })).toBe(false);
    expect(ok({ field: 'city', op: 'contains', value: 'x'.repeat(201) })).toBe(false);
    expect(ok({ field: 'city', op: 'is_null', value: 1 })).toBe(false);
    expect(
      QuerySpec.safeParse({ ...q, filters: Array(11).fill({ field: 'city', op: 'is_null' }) }).success,
    ).toBe(false);
  });
});

describe('validateQuerySpecAgainstDataset', () => {
  const spec = (over: Record<string, unknown>): QuerySpec =>
    QuerySpec.parse({
      datasetId: U(10),
      dimensions: [{ field: 'city' }],
      measures: ['revenue'],
      ...over,
    });
  const run = (s: QuerySpec) => validateQuerySpecAgainstDataset(s, dataset);
  it('passes a valid spec', () => {
    expect(
      run(
        spec({
          dimensions: [{ field: 'order_date', grain: 'month' }],
          sort: [{ field: 'revenue', dir: 'desc' }],
        }),
      ),
    ).toEqual([]);
  });
  it('flags unknown fields with paths', () => {
    expect(run(spec({ dimensions: [{ field: 'nope' }] }))[0]).toMatchObject({
      path: 'dimensions.0.field',
      code: 'unknown_field',
    });
    expect(run(spec({ measures: ['nope'] }))[0]?.code).toBe('unknown_field');
    expect(run(spec({ filters: [{ field: 'nope', op: 'is_null' }] }))[0]?.code).toBe('unknown_field');
  });
  it('grain only on date dimensions', () => {
    expect(run(spec({ dimensions: [{ field: 'city', grain: 'day' }] }))[0]).toMatchObject({
      code: 'invalid_query',
    });
  });
  it('filters reference dimensions only; sort fields must be selected', () => {
    expect(run(spec({ filters: [{ field: 'revenue', op: 'gt', value: 1 }] }))[0]?.code).toBe(
      'invalid_query',
    );
    expect(run(spec({ sort: [{ field: 'qty', dir: 'asc' }] }))[0]?.code).toBe('invalid_query');
  });
  it('op/type compatibility', () => {
    expect(run(spec({ filters: [{ field: 'city', op: 'gt', value: 1 }] }))[0]?.code).toBe(
      'invalid_query',
    );
    expect(run(spec({ filters: [{ field: 'qty', op: 'contains', value: 'a' }] }))[0]?.code).toBe(
      'invalid_query',
    );
    expect(run(spec({ filters: [{ field: 'qty', op: 'gt', value: 1 }] }))).toEqual([]);
  });
});

describe('ChartSpec', () => {
  const base = {
    id: U(20),
    dashboardId: U(21),
    datasetId: U(10),
    title: 'Revenue',
    type: 'bar',
    query: { datasetId: U(10), dimensions: [{ field: 'city' }], measures: ['revenue'] },
    viz: {},
    position: { x: 0, y: 0, w: 6, h: 6 },
  };
  it('accepts a bar chart and fills viz defaults (INR/indian)', () => {
    const r = ChartSpec.parse(base);
    expect(r.viz.valueFormat).toEqual(DEFAULT_NUMBER_FORMAT);
    expect(r.viz.showLegend).toBe(true);
  });
  it('requires query.datasetId === datasetId', () => {
    expect(ChartSpec.safeParse({ ...base, query: { ...base.query, datasetId: U(99) } }).success).toBe(
      false,
    );
  });
  it('enforces per-type shapes', () => {
    const q2 = { ...base.query, measures: ['revenue', 'qty'] };
    expect(ChartSpec.safeParse({ ...base, type: 'pie' }).success).toBe(true);
    expect(ChartSpec.safeParse({ ...base, type: 'donut', query: q2 }).success).toBe(false);
    expect(ChartSpec.safeParse({ ...base, type: 'kpi' }).success).toBe(false);
    expect(
      ChartSpec.safeParse({ ...base, type: 'kpi', query: { ...base.query, dimensions: [] } }).success,
    ).toBe(true);
    expect(
      ChartSpec.safeParse({ ...base, type: 'table', query: { ...base.query, measures: [] } }).success,
    ).toBe(true);
  });
  it('combo needs series referencing query measures', () => {
    const query = { ...base.query, measures: ['revenue', 'qty'] };
    const series = [
      { measure: 'revenue', as: 'bar', axis: 'left' },
      { measure: 'qty', as: 'line', axis: 'right' },
    ];
    expect(ChartSpec.safeParse({ ...base, type: 'combo', query, viz: { series } }).success).toBe(true);
    expect(ChartSpec.safeParse({ ...base, type: 'combo', query }).success).toBe(false);
    expect(
      ChartSpec.safeParse({
        ...base,
        type: 'combo',
        query,
        viz: { series: [{ measure: 'zzz', as: 'bar', axis: 'left' }] },
      }).success,
    ).toBe(false);
    expect(ChartSpec.safeParse({ ...base, viz: { series } }).success).toBe(false);
  });
  it('position bounds', () => {
    const pos = (p: object): boolean =>
      ChartSpec.safeParse({ ...base, position: { ...base.position, ...p } }).success;
    expect(pos({ x: 12 })).toBe(false);
    expect(pos({ w: 13 })).toBe(false);
    expect(pos({ h: 25 })).toBe(false);
    expect(pos({ y: -1 })).toBe(false);
    expect(pos({ x: 8, w: 6 })).toBe(false);
    expect(pos({ x: 6, w: 6 })).toBe(true);
  });
  it('create request omits ids', () => {
    const body: Record<string, unknown> = { ...base };
    delete body.id;
    delete body.dashboardId;
    expect(CreateChartRequest.safeParse(body).success).toBe(true);
  });
});

describe('NumberFormat', () => {
  it('defaults to INR / indian', () => {
    expect(NumberFormat.parse({})).toEqual({
      style: 'currency',
      currency: 'INR',
      notation: 'indian',
      compact: false,
      decimals: 2,
    });
    expect(NumberFormat.parse({})).toEqual(DEFAULT_NUMBER_FORMAT);
  });
  it('validates decimals, currency and style/currency coupling', () => {
    expect(NumberFormat.safeParse({ decimals: 5 }).success).toBe(false);
    expect(NumberFormat.safeParse({ decimals: -1 }).success).toBe(false);
    expect(NumberFormat.safeParse({ currency: 'GBP' }).success).toBe(false);
    expect(NumberFormat.safeParse({ style: 'currency', currency: 'USD' }).success).toBe(true);
    expect(NumberFormat.safeParse({ style: 'number', currency: 'INR' }).success).toBe(false);
    expect(NumberFormat.safeParse({ style: 'percent', notation: 'international' }).success).toBe(true);
    expect(NumberFormat.safeParse({ notation: 'si' }).success).toBe(false);
  });
});

describe('requests and errors', () => {
  const query = { datasetId: U(10), measures: ['revenue'] };
  it('PreviewQueryRequest requires an explicit previewTenant', () => {
    const base = { workspaceId: U(1), query };
    expect(PreviewQueryRequest.safeParse(base).success).toBe(false);
    expect(PreviewQueryRequest.safeParse({ ...base, previewTenant: { mode: 'all' } }).success).toBe(
      true,
    );
    const r = PreviewQueryRequest.parse({
      ...base,
      previewTenant: { mode: 'value', value: 'acme' },
    });
    expect(r.cache).toBe('default');
    expect(
      PreviewQueryRequest.safeParse({ ...base, previewTenant: { mode: 'other' } }).success,
    ).toBe(false);
    expect(
      PreviewQueryRequest.safeParse({ ...base, previewTenant: { mode: 'all' }, tenant: 'x' }).success,
    ).toBe(false);
  });
  it('filterValues accept scalars, arrays and ranges', () => {
    const r = PreviewQueryRequest.safeParse({
      workspaceId: U(1),
      query,
      previewTenant: { mode: 'all' },
      filterValues: { city: ['a', 'b'], dates: { from: '2026-01-01', to: '2026-02-01' }, one: 'x' },
    });
    expect(r.success).toBe(true);
  });
  it('UpdateDashboardRequest requires version', () => {
    expect(UpdateDashboardRequest.safeParse({ name: 'x' }).success).toBe(false);
    expect(UpdateDashboardRequest.safeParse({ name: 'x', version: 1 }).success).toBe(true);
  });
  it('new error codes exist with the specified statuses', () => {
    for (const code of Object.keys(EMBED_ERRORS)) {
      expect(ApiErrorCode.safeParse(code).success).toBe(true);
    }
    expect(EMBED_ERRORS.version_conflict.status).toBe(409);
    expect(EMBED_ERRORS.blocked_host.status).toBe(422);
    expect(EMBED_ERRORS.query_failed.status).toBe(502);
    expect(EMBED_ERRORS.query_timeout.status).toBe(504);
    expect(EMBED_ERRORS.unknown_field.status).toBe(400);
  });
});

describe('datasource write-access acknowledgement', () => {
  const ws = '00000000-0000-4000-8000-000000000001';
  const mssql = { type: 'mssql', host: 'h', port: 1433, database: 'd', user: 'sa', trustServerCertificate: false };
  it('is accepted for postgres, mysql and mssql', () => {
    for (const config of [
      mssql,
      { type: 'postgres', host: 'h', port: 5432, database: 'd', user: 'u', ssl: { mode: 'require' } },
      { type: 'mysql', host: 'h', port: 3306, database: 'd', user: 'u', ssl: { mode: 'require' } },
    ]) {
      const r = CreateDatasourceRequest.safeParse({
        workspaceId: ws,
        name: 'n',
        config,
        secret: { password: 'p' },
        acceptWriteAccess: true,
      });
      expect(r.success).toBe(true);
    }
  });
  it('is refused for warehouse and demo types', () => {
    const r = CreateDatasourceRequest.safeParse({
      workspaceId: ws,
      name: 'n',
      config: { type: 'bigquery', projectId: 'my-project-1', dataset: 'ds' },
      secret: { password: '{}' },
      acceptWriteAccess: true,
    });
    expect(r.success).toBe(false);
    expect(
      CreateDatasourceRequest.safeParse({ workspaceId: ws, name: 'n', config: { type: 'demo' }, acceptWriteAccess: true })
        .success,
    ).toBe(false);
  });
});
