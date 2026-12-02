import type { Dashboard, Dataset, DashboardFilterValues } from '@noesis/shared';
import { coerceBound, coerceScalar, QueryEngineError } from '@noesis/query-engine';

type FilterValue = DashboardFilterValues[string];

/**
 * Checks one filter value against its control and every target dimension type. Returns an error
 * message, or null when valid. Used for `fixedFilters` at mint time.
 */
export function filterValueIssue(
  filter: Dashboard['filters'][number],
  value: FilterValue,
  datasets: ReadonlyMap<string, Pick<Dataset, 'dimensions'>>,
): string | null {
  try {
    for (const t of filter.targets) {
      const dim = datasets.get(t.datasetId)?.dimensions.find((d) => d.name === t.field);
      if (!dim) return 'Filter target not found';
      const path = `fixedFilters.${filter.id}`;
      if (filter.control === 'select') {
        if (typeof value === 'object') return 'Expected a single value';
        coerceScalar(dim, value, path);
      } else if (filter.control === 'multi_select') {
        if (!Array.isArray(value)) return 'Expected a list of values';
        if (value.length === 0) return 'A fixed multi-select filter needs at least one value';
        for (const v of value) coerceScalar(dim, v, path);
      } else {
        if (Array.isArray(value) || typeof value !== 'object') return 'Expected a date range';
        coerceBound(dim, value.from, path);
        coerceBound(dim, value.to, path);
      }
    }
    return null;
  } catch (e) {
    if (e instanceof QueryEngineError) return 'Value does not match the filter target type';
    throw e;
  }
}

/**
 * Effective filter values: client values (only ids in `allowed`) with `fixed` applied last, so a
 * fixed filter always wins. Returns the offending id when a client key is not allowed.
 */
export function mergeFilterValues(
  client: DashboardFilterValues | undefined,
  allowed: readonly string[],
  fixed: DashboardFilterValues | undefined,
): { ok: true; values: DashboardFilterValues } | { ok: false; id: string } {
  const allow = new Set(allowed);
  for (const id of Object.keys(client ?? {})) {
    if (!allow.has(id)) return { ok: false, id };
  }
  return { ok: true, values: { ...(client ?? {}), ...(fixed ?? {}) } };
}
