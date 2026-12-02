import { describe, expect, it, vi } from 'vitest';
import type { DashboardFilter, Dataset } from '@noesis/shared';
import { buildCacheKey, canonicalJson } from '../cache';
import { dataset, spec, SRC_ID, WS } from '../compiler/fixtures';
import { hashTenant, type QueryLogEntry } from '../log';
import { createConsoleScope, createEmbedScope } from '../tenant';
import type { Connector, LoadedDatasource, RawResult } from '../types';
import { runQuery, type EngineStore, type RunDeps, type RunQueryInput } from './index';

const datasource: LoadedDatasource = {
  id: SRC_ID,
  workspaceId: WS,
  type: 'postgres',
  config: { type: 'postgres' } as unknown as LoadedDatasource['config'],
  configVersion: 4,
  status: 'active',
  secretCiphertext: 'v1.x.y.z',
  secretKeyVersion: 1,
};

function setup(over: { ds?: Dataset; src?: LoadedDatasource; raw?: RawResult | Error; cached?: unknown } = {}) {
  const puts: unknown[] = [];
  const logs: QueryLogEntry[] = [];
  const execute = vi.fn(async () => {
    if (over.raw instanceof Error) throw over.raw;
    return over.raw ?? { columns: ['orders'], rows: [[3]], truncated: false };
  });
  const connector: Connector = { dialect: 'postgres', execute };
  const store: EngineStore = {
    loadDataset: async (id, ws) => (id === dataset.id && ws === WS ? (over.ds ?? dataset) : null),
    loadDatasource: async () => over.src ?? datasource,
    get: vi.fn(async () => over.cached ?? null),
    put: async (e) => {
      puts.push(e);
    },
    purgeExpired: vi.fn(async () => undefined),
  };
  const deps: RunDeps = {
    store,
    getConnector: async () => connector,
    onLog: (e) => logs.push(e),
    tenantHashSecret: 's3cret',
    random: () => 0.9,
  };
  return { deps, execute, puts, logs, store };
}

const base = (over: Partial<RunQueryInput> = {}): RunQueryInput =>
  ({
    workspaceId: WS,
    spec: spec({ measures: ['orders'] }),
    cache: 'default',
    requestId: 'r1',
    source: 'console',
    scope: { kind: 'tenant', value: 'acme' },
    ...over,
  }) as RunQueryInput;

describe('runQuery', () => {
  it('executes, caches and logs hashes only', async () => {
    const t = setup();
    const res = await runQuery(t.deps, base());
    expect(res).toMatchObject({ rowCount: 1, truncated: false, cache: 'miss', rows: [[3]] });
    expect(t.puts).toHaveLength(1);
    expect(t.logs).toHaveLength(1);
    const log = t.logs[0]!;
    expect(log.tenantValueHash).toBe(hashTenant('s3cret', 'acme'));
    expect(JSON.stringify(log)).not.toContain('acme');
    expect(log.sqlHash).toMatch(/^[0-9a-f]{64}$/);
    expect(log.status).toBe('ok');
  });

  it('detects truncation with limit + 1 and drops the extra row', async () => {
    const t = setup({ raw: { columns: ['orders'], rows: [[1], [2], [3]], truncated: false } });
    const res = await runQuery(t.deps, base({ spec: spec({ measures: ['orders'], limit: 2 }) }));
    expect(res.truncated).toBe(true);
    expect(res.rows).toHaveLength(2);
    expect(t.execute).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ maxRows: 3 }));
  });

  it('serves a cache hit without touching the connector', async () => {
    const cached = { columns: [], rows: [], rowCount: 0, truncated: false };
    const t = setup({ cached });
    const res = await runQuery(t.deps, base());
    expect(res.cache).toBe('hit');
    expect(t.execute).not.toHaveBeenCalled();
    expect(t.logs[0]!.status).toBe('cache_hit');
  });

  it('bypass skips lookup but writes', async () => {
    const t = setup({ cached: { columns: [], rows: [], rowCount: 0, truncated: false } });
    const res = await runQuery(t.deps, base({ cache: 'bypass' }));
    expect(res.cache).toBe('bypass');
    expect(t.store.get).not.toHaveBeenCalled();
    expect(t.puts).toHaveLength(1);
  });

  it('does not cache when ttl is 0', async () => {
    const t = setup({ ds: { ...dataset, cacheTtlSeconds: 0 } });
    await runQuery(t.deps, base());
    expect(t.puts).toHaveLength(0);
    expect(t.store.get).not.toHaveBeenCalled();
  });

  it('maps driver errors to codes without carrying the message', async () => {
    const t = setup({ raw: new Error("syntax error near 'acme'") });
    const err = await runQuery(t.deps, base()).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'query_failed', message: 'query_failed' });
    expect(t.logs[0]).toMatchObject({ status: 'error', errorCode: 'query_failed' });
  });

  it('times out with query_timeout', async () => {
    const t = setup();
    t.deps.timeoutMs = -1999; // deadline = 1 ms
    t.deps.getConnector = async () => ({
      dialect: 'postgres',
      execute: () => new Promise<RawResult>(() => undefined),
    });
    await expect(runQuery(t.deps, base())).rejects.toMatchObject({ code: 'query_timeout' });
    expect(t.logs[0]!.status).toBe('timeout');
  });

  it('requires an active datasource and a workspace-scoped dataset', async () => {
    await expect(runQuery(setup({ src: { ...datasource, status: 'error' } }).deps, base())).rejects.toMatchObject({
      code: 'datasource_inactive',
    });
    await expect(
      runQuery(setup().deps, base({ workspaceId: '99999999-9999-4999-8999-999999999999' })),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('normalises bigint, decimal strings and dates', async () => {
    const t = setup({
      raw: {
        columns: ['order_date', 'revenue', 'orders'],
        rows: [[new Date('2026-01-02T00:00:00Z'), '1234.50', 9007199254740993n]],
        truncated: false,
      },
    });
    const res = await runQuery(
      t.deps,
      base({
        spec: spec({ dimensions: [{ field: 'order_date' }], measures: ['revenue', 'orders'] }),
      }),
    );
    expect(res.rows[0]).toEqual(['2026-01-02', 1234.5, '9007199254740993']);
  });

  it('merges only declared dashboard filters', async () => {
    const declared: DashboardFilter[] = [
      { id: 'region', label: 'Region', control: 'select', targets: [{ datasetId: dataset.id, field: 'region' }] },
    ];
    const t = setup();
    await runQuery(t.deps, base({ dashboardFilters: declared, filterValues: { region: 'West' } }));
    const sent = (t.execute.mock.calls[0] as unknown as [{ parameters: unknown[] }])[0];
    expect(sent.parameters).toContain('West');
    await expect(
      runQuery(setup().deps, base({ dashboardFilters: declared, filterValues: { other: 'x' } })),
    ).rejects.toMatchObject({ code: 'invalid_query' });
  });
});

describe('scope rules', () => {
  it('console_all is rejected at runtime for the embed source', async () => {
    const t = setup();
    const input = base({ source: 'embed', scope: { kind: 'console_all' } as never });
    await expect(runQuery(t.deps, input)).rejects.toMatchObject({ code: 'forbidden' });
    expect(t.execute).not.toHaveBeenCalled();
  });

  it('embed requires an embeddable dataset', async () => {
    const t = setup({ ds: { ...dataset, embeddable: false } });
    await expect(
      runQuery(t.deps, base({ source: 'embed', scope: createEmbedScope('acme') as never })),
    ).rejects.toMatchObject({ code: 'dataset_not_embeddable' });
  });

  it('createConsoleScope maps the preview pick', () => {
    expect(createConsoleScope('viewer', { mode: 'all' })).toEqual({ kind: 'console_all' });
    expect(createConsoleScope('editor', { mode: 'value', value: 'acme' })).toEqual({ kind: 'tenant', value: 'acme' });
  });
});

describe('demo datasource pinning (defence in depth)', () => {
  const demo: LoadedDatasource = { ...datasource, type: 'demo', secretCiphertext: null, secretKeyVersion: null };
  const sources: [string, string][] = [
    ['pg_catalog', 'pg_proc'],
    ['information_schema', 'tables'],
    ['public', 'noesis_atlas_sources'],
    ['public', 'NOESIS_DEMO_ORDERS'],
    ['public', '"noesis_demo_orders"'],
    ['PUBLIC', 'noesis_demo_orders'],
    ['public', 'noesis_demo_orders '],
    ['public', 'noesis_demo_orders2'],
  ];
  it.each(sources)('refuses %s.%s without connecting', async (schema, table) => {
    const t = setup({ src: demo, ds: { ...dataset, source: { schema, table } } });
    await expect(runQuery(t.deps, base())).rejects.toMatchObject({ code: 'invalid_query' });
    expect(t.execute).not.toHaveBeenCalled();
  });
  it.each(['noesis_demo_orders', 'noesis_demo_customers'])('allows public.%s', async (table) => {
    const t = setup({ src: demo, ds: { ...dataset, source: { schema: 'public', table } } });
    await expect(runQuery(t.deps, base())).resolves.toMatchObject({ rowCount: 1 });
  });
});

describe('cache keys', () => {
  const k = {
    datasourceId: 'a',
    datasourceConfigVersion: 1,
    datasetId: 'b',
    datasetVersion: 1,
    dialect: 'postgres' as const,
    sql: 'select 1',
    params: ['acme'],
  };
  it('is stable, order-independent and sensitive to versions, tenant and sql', () => {
    expect(buildCacheKey(k)).toBe(buildCacheKey({ ...k }));
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
    const base = buildCacheKey(k);
    expect(buildCacheKey({ ...k, datasourceConfigVersion: 2 })).not.toBe(base);
    expect(buildCacheKey({ ...k, datasetVersion: 2 })).not.toBe(base);
    expect(buildCacheKey({ ...k, params: ['globex'] })).not.toBe(base);
    expect(buildCacheKey({ ...k, sql: 'select 2' })).not.toBe(base);
    expect(buildCacheKey({ ...k, dialect: 'mysql' })).not.toBe(base);
    expect(base).toMatch(/^[0-9a-f]{64}$/);
  });
});
