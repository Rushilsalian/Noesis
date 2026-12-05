import {
  QueryResult,
  type Dashboard,
  type Dataset,
  type EmbedChart,
  type EmbedClaims,
  type EmbedDashboard,
  type EmbedFilter,
} from '@noesis/shared';
import {
  buildCacheKey,
  compileQuery,
  createEmbedScope,
  dialectOf,
  parseCached,
  resolveDashboardFilters,
} from '@noesis/query-engine';
import { getWorkspacePlan } from '../billing/limits';
import { loadDatasource } from '../embed/engine';
import { DATASET_COLUMNS, rowToDataset } from '../embed/mappers';
import { ok, type EResult } from '../embed/result';
import type { Db } from '../db';

/** Grain of the first date dimension that has one: lets the SDK label month/quarter buckets. */
function grainOf(chart: Dashboard['charts'][number]): EmbedChart['grain'] {
  return chart.query.dimensions.find((d) => d.grain !== undefined)?.grain;
}

function publicCharts(spec: Dashboard): EmbedChart[] {
  return spec.charts.map((c) => {
    const grain = grainOf(c);
    return {
      id: c.id,
      title: c.title,
      type: c.type,
      viz: c.viz,
      position: c.position,
      ...(grain ? { grain } : {}),
    };
  });
}

/** Only allowed and fixed filters are exposed; fixed ones are read-only. No targets leak. */
function publicFilters(spec: Dashboard, claims: EmbedClaims): EmbedFilter[] {
  const allowed = new Set(claims.allowed_filters);
  const fixed = claims.fixed_filters ?? {};
  const out: EmbedFilter[] = [];
  for (const f of spec.filters) {
    if (f.id in fixed) {
      out.push({ id: f.id, label: f.label, control: f.control, fixedValue: fixed[f.id] as NonNullable<EmbedFilter['fixedValue']> });
    } else if (allowed.has(f.id)) {
      out.push({ id: f.id, label: f.label, control: f.control });
    }
  }
  return out;
}

/**
 * Cache-only lookups for every chart compiled with the fixed filters (no client values), in ONE
 * `in (...)` query. Misses and any failure are simply left to the client. The tenant is part of
 * the compiled parameters, hence of the cache key: results are per tenant.
 */
async function prefetch(
  db: Db,
  spec: Dashboard,
  claims: EmbedClaims,
): Promise<Record<string, QueryResult>> {
  const out: Record<string, QueryResult> = {};
  try {
    const ids = [...new Set(spec.charts.map((c) => c.datasetId))];
    if (ids.length === 0) return out;
    const { data: rows, error } = await db
      .from('noesis_datasets')
      .select(DATASET_COLUMNS)
      .eq('workspace_id', claims.ws)
      .in('id', ids);
    if (error) return out;
    const datasets = new Map<string, Dataset>();
    for (const r of rows ?? []) {
      const d = rowToDataset(r);
      if (d) datasets.set(d.id, d);
    }
    const sourceIds = [...new Set([...datasets.values()].map((d) => d.datasourceId))];
    const sources = new Map(
      await Promise.all(
        sourceIds.map(async (id) => [id, await loadDatasource(db, id, claims.ws)] as const),
      ),
    );
    const keyToChart = new Map<string, string[]>();
    for (const c of spec.charts) {
      const ds = datasets.get(c.datasetId);
      const src = ds ? sources.get(ds.datasourceId) : null;
      if (!ds || !src || src.status !== 'active' || !ds.embeddable || ds.cacheTtlSeconds <= 0) continue;
      try {
        const dialect = dialectOf(src.type);
        const resolved = resolveDashboardFilters(
          c.query,
          spec.filters,
          claims.fixed_filters,
          new Set(Object.keys(claims.fixed_filters ?? {})),
        );
        const compiled = compileQuery({
          spec: resolved,
          dataset: ds,
          dialect,
          scope: createEmbedScope(claims.tenant_value),
        });
        const key = buildCacheKey({
          datasourceId: src.id,
          datasourceConfigVersion: src.configVersion,
          datasetId: ds.id,
          datasetVersion: ds.version,
          dialect,
          sql: compiled.sql,
          params: compiled.parameters,
        });
        keyToChart.set(key, [...(keyToChart.get(key) ?? []), c.id]);
      } catch {
        /* a chart that does not compile is left to the client query, which reports the error */
      }
    }
    if (keyToChart.size === 0) return out;
    const { data: hits, error: cacheError } = await db
      .from('noesis_query_cache')
      .select('cache_key, result')
      .eq('workspace_id', claims.ws)
      .in('cache_key', [...keyToChart.keys()])
      .gt('expires_at', new Date().toISOString());
    if (cacheError) return out;
    for (const h of hits ?? []) {
      const payload = parseCached(h.result);
      if (!payload) continue;
      for (const chartId of keyToChart.get(h.cache_key) ?? []) {
        out[chartId] = { ...payload, cache: 'hit', durationMs: 0 };
      }
    }
  } catch {
    return {};
  }
  return out;
}

/** GET service: the dashboard has already been authorized from the verified token. */
export async function getEmbedDashboard(
  db: Db,
  spec: Dashboard,
  publishedVersion: number,
  claims: EmbedClaims,
): Promise<EResult<EmbedDashboard>> {
  const [plan, prefetched] = await Promise.all([
    getWorkspacePlan(db, spec.workspaceId),
    prefetch(db, spec, claims),
  ]);
  return ok({
    id: spec.id,
    name: spec.name,
    publishedVersion,
    showBranding: !plan.hideBranding,
    filters: publicFilters(spec, claims),
    charts: publicCharts(spec),
    prefetched,
  });
}
