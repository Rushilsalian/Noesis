import { QuerySpec, type DashboardFilterValues, type Dashboard, type EmbedClaims, type EmbedQueryRequest, type QueryResult } from '@noesis/shared';
import { createEmbedScope, runQuery } from '@noesis/query-engine';
import { createRunDeps, scheduleAfter, writeQueryLog } from '../embed/engine';
import { engineFail, fail, ok, type EResult } from '../embed/result';
import type { Db } from '../db';
import { mergeFilterValues } from './filters';

/**
 * Embed query. The client may only name a published chart (with allowed filter values) or a
 * filter whose options it wants. The tenant comes ONLY from the verified claims; fixed filters
 * are applied last and always win. Charts are read only from `published_spec`.
 */
export async function embedQuery(
  db: Db,
  spec: Dashboard,
  claims: EmbedClaims,
  req: EmbedQueryRequest,
  requestId: string,
): Promise<EResult<QueryResult>> {
  const fixed = claims.fixed_filters;
  let querySpec: QuerySpec;
  let chartId: string | undefined;
  let filterValues: DashboardFilterValues | undefined;

  if (req.kind === 'chart') {
    const chart = spec.charts.find((c) => c.id === req.chartId);
    if (!chart) return fail('not_found');
    const merged = mergeFilterValues(req.filterValues, claims.allowed_filters, fixed);
    if (!merged.ok) {
      return fail('validation_failed', [{ path: `filterValues.${merged.id}`, message: 'Filter is not allowed' }]);
    }
    querySpec = chart.query;
    chartId = chart.id;
    filterValues = merged.values;
  } else {
    if (!claims.allowed_filters.includes(req.filterId)) {
      return fail('validation_failed', [{ path: 'filterId', message: 'Filter is not allowed' }]);
    }
    const filter = spec.filters.find((f) => f.id === req.filterId);
    const target = filter?.targets[0];
    if (!filter || !target) return fail('not_found');
    const built = QuerySpec.safeParse({
      datasetId: target.datasetId,
      dimensions: [{ field: target.field }],
      measures: [],
      sort: [{ field: target.field, dir: 'asc' }],
      limit: 200,
    });
    if (!built.success) return fail('internal');
    querySpec = built.data;
    // Fixed filters still scope the options, so they cannot reveal rows outside the fixed scope.
    filterValues = fixed;
  }

  try {
    const deps = {
      ...createRunDeps(db),
      onLog: (entry: Parameters<typeof writeQueryLog>[1]) =>
        scheduleAfter(() => writeQueryLog(db, entry, { apiKeyId: claims.akid })),
    };
    const result = await runQuery(deps, {
      source: 'embed',
      scope: createEmbedScope(claims.tenant_value),
      workspaceId: claims.ws,
      spec: querySpec,
      filterValues,
      dashboardFilters: spec.filters,
      emptyMeansNone: new Set(Object.keys(fixed ?? {})),
      dashboardId: spec.id,
      ...(chartId ? { chartId } : {}),
      cache: 'default',
      requestId,
    });
    return ok(result);
  } catch (e) {
    // Public callers get the code only: never field names or other details of the query.
    const f = engineFail(e);
    return f.ok ? f : fail(f.code);
  }
}
