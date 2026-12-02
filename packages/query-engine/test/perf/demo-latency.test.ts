import { describe, expect, it } from 'vitest';
import type { Dataset, QuerySpec } from '@noesis/shared';
import { createGetConnector } from '../../src/connectors';
import { dataset as fixtureDataset, spec } from '../../src/compiler/fixtures';
import type { CacheEntry, CacheStore } from '../../src/cache';
import { runQuery, type EngineStore } from '../../src/run';
import type { LoadedDatasource } from '../../src/types';

/**
 * Latency harness for the engine against the real demo database (not part of CI).
 * Skipped unless BOTH are set:
 *   NOESIS_DEMO_DATABASE_URL  Supavisor URL for noesis_demo_reader (Vercel env / .env.local only)
 *   NOESIS_PERF=1             explicit opt-in
 * Optional: NOESIS_PERF_N (queries per chart shape, default 50).
 *
 *   NOESIS_PERF=1 pnpm exec vitest run packages/query-engine/test/perf --reporter=verbose
 *
 * Budgets (TechnicalArchitecture.md section 10, engine portion only; the end-to-end route and
 * browser numbers come from apps/web/e2e/embed-perf.e2e.ts against the preview):
 *   first chart < 1.5 s on cache hit, < 4 s on miss. The engine-only p95 must stay well inside.
 */

const url = process.env.NOESIS_DEMO_DATABASE_URL;
const enabled = Boolean(url) && process.env.NOESIS_PERF === '1';
const N = Math.max(5, Number(process.env.NOESIS_PERF_N ?? 50) || 50);

const WS = '11111111-1111-4111-8111-111111111111';
const DS = '22222222-2222-4222-8222-222222222222';
const SRC = '33333333-3333-4333-8333-333333333333';

const dataset: Dataset = {
  ...fixtureDataset,
  id: DS,
  workspaceId: WS,
  datasourceId: SRC,
  source: { schema: 'public', table: 'noesis_demo_orders' },
  dimensions: [
    { name: 'region', label: 'Region', column: 'region', type: 'string' },
    { name: 'category', label: 'Category', column: 'category', type: 'string' },
    { name: 'order_date', label: 'Order date', column: 'order_date', type: 'date' },
  ],
  measures: [
    { name: 'orders', label: 'Orders', agg: 'count', column: null, format: fixtureDataset.measures[0]!.format },
    { name: 'revenue', label: 'Revenue', agg: 'sum', column: 'amount_inr', format: fixtureDataset.measures[0]!.format },
  ],
  cacheTtlSeconds: 600,
};

const source: LoadedDatasource = {
  id: SRC,
  workspaceId: WS,
  type: 'demo',
  config: { type: 'demo' },
  configVersion: 1,
  status: 'active',
  secretCiphertext: null,
  secretKeyVersion: null,
};

function memoryStore(): EngineStore {
  const cache = new Map<string, CacheEntry>();
  return {
    loadDataset: async () => dataset,
    loadDatasource: async () => source,
    get: async (key) => {
      const e = cache.get(key);
      return e && e.expiresAt.getTime() > Date.now() ? e.payload : null;
    },
    put: async (entry) => {
      cache.set(entry.key, entry);
    },
    purgeExpired: async () => undefined,
  } satisfies EngineStore & CacheStore;
}

const SHAPES: Record<string, QuerySpec> = {
  kpi: spec({ measures: ['revenue'] }),
  bar: spec({ dimensions: [{ field: 'region' }], measures: ['revenue'], sort: [{ field: 'revenue', dir: 'desc' }], limit: 20 }),
  line: spec({ dimensions: [{ field: 'order_date', grain: 'month' }], measures: ['revenue', 'orders'], sort: [{ field: 'order_date', dir: 'asc' }] }),
  donut: spec({ dimensions: [{ field: 'category' }], measures: ['orders'], limit: 12 }),
  table: spec({ dimensions: [{ field: 'region' }, { field: 'category' }], measures: ['orders', 'revenue'], limit: 100 }),
};

function pct(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;
}

describe.skipIf(!enabled)('engine latency against the demo database', () => {
  it(
    'meets the miss and hit budgets (p95)',
    async () => {
      const store = memoryStore();
      const getConnector = createGetConnector();
      const deps = { store, getConnector, tenantHashSecret: 'perf-harness-secret' };
      const report: Record<string, { miss: number[]; hit: number[] }> = {};

      for (const [name, s] of Object.entries(SHAPES)) {
        const miss: number[] = [];
        const hit: number[] = [];
        // warm the pool so connection setup is not billed to the first sample
        await runQuery(deps, { source: 'embed', workspaceId: WS, spec: s, scope: { kind: 'tenant', value: 'acme' }, cache: 'bypass', requestId: 'warm' });
        for (let i = 0; i < N; i += 1) {
          const t0 = performance.now();
          const r = await runQuery(deps, { source: 'embed', workspaceId: WS, spec: s, scope: { kind: 'tenant', value: 'acme' }, cache: 'bypass', requestId: `miss-${i}` });
          miss.push(performance.now() - t0);
          expect(r.cache).toBe('bypass');
          expect(r.rowCount).toBeGreaterThan(0);
        }
        await runQuery(deps, { source: 'embed', workspaceId: WS, spec: s, scope: { kind: 'tenant', value: 'acme' }, cache: 'default', requestId: 'prime' });
        for (let i = 0; i < N; i += 1) {
          const t0 = performance.now();
          const r = await runQuery(deps, { source: 'embed', workspaceId: WS, spec: s, scope: { kind: 'tenant', value: 'acme' }, cache: 'default', requestId: `hit-${i}` });
          hit.push(performance.now() - t0);
          expect(r.cache).toBe('hit');
        }
        miss.sort((x, y) => x - y);
        hit.sort((x, y) => x - y);
        report[name] = { miss, hit };
      }

      const rows = Object.entries(report).map(([name, { miss, hit }]) => ({
        chart: name,
        n: N,
        miss_p50_ms: Math.round(pct(miss, 50)),
        miss_p95_ms: Math.round(pct(miss, 95)),
        hit_p50_ms: Math.round(pct(hit, 50)),
        hit_p95_ms: Math.round(pct(hit, 95)),
      }));
      // Counts and timings only; no query results or tenant values are printed.
      process.stdout.write(`\n${JSON.stringify(rows, null, 2)}\n`);

      for (const r of rows) {
        expect(r.miss_p95_ms, `${r.chart} miss p95`).toBeLessThan(4000);
        expect(r.hit_p95_ms, `${r.chart} hit p95`).toBeLessThan(1500);
      }
    },
    10 * 60_000,
  );
});
