import {
  IsoDate,
  isDatasetSourceAllowed,
  validateQuerySpecAgainstDataset,
  type Dashboard,
  type DashboardFilter,
  type DashboardFilterValues,
  type Dataset,
  type Dimension,
  type Filter,
  type QuerySpec,
  type Scalar,
} from '@noesis/shared';
import { QueryEngineError, type ErrorDetail } from './errors';

export * from './errors';

/** Maximum filters after dashboard filters are merged in (10 own + 8 dashboard). */
export const MAX_MERGED_FILTERS = 18;

const NUMERIC = /^-?\d+(\.\d+)?$/;
const invalid = (path: string, message: string): QueryEngineError =>
  new QueryEngineError('invalid_query', [{ path, message }]);

/**
 * Defence in depth: a `demo` datasource may only serve the two demo tables
 * (its role can read shared catalogs). Run before any compile.
 */
export function assertDatasetSourceAllowed(
  datasourceType: string,
  source: { schema: string; table: string },
): void {
  if (!isDatasetSourceAllowed(datasourceType, source)) {
    throw new QueryEngineError('invalid_query', [
      { path: 'source', message: 'This source is not allowed for the demo datasource' },
    ]);
  }
}

/** Coerces a filter value to the dimension's type or throws `invalid_query`. */
export function coerceScalar(
  dim: Pick<Dimension, 'type'>,
  v: Scalar,
  path: string,
): string | number | boolean {
  switch (dim.type) {
    case 'string':
      return typeof v === 'string' ? v : String(v);
    case 'number': {
      if (typeof v === 'number') return v;
      if (typeof v === 'string' && NUMERIC.test(v.trim()) && Number.isFinite(Number(v.trim()))) return Number(v.trim());
      throw invalid(path, 'Expected a number');
    }
    case 'boolean': {
      if (typeof v === 'boolean') return v;
      if (v === 'true') return true;
      if (v === 'false') return false;
      throw invalid(path, 'Expected a boolean');
    }
    case 'date':
    case 'datetime': {
      if (typeof v === 'string' && IsoDate.safeParse(v).success) return v;
      throw invalid(path, 'Expected an ISO date');
    }
  }
}

/** Range bounds: numbers for number dimensions, ISO strings for date dimensions. */
export function coerceBound(
  dim: Pick<Dimension, 'type'>,
  v: number | string,
  path: string,
): number | string {
  if (dim.type === 'number') return coerceScalar(dim, v, path) as number;
  if ((dim.type === 'date' || dim.type === 'datetime') && typeof v === 'string') {
    return coerceScalar(dim, v, path) as string;
  }
  throw invalid(path, 'Range value does not match the dimension type');
}

/** Returns the spec with dashboard filter values merged into its filters (input not mutated). */
export function resolveDashboardFilters(
  spec: QuerySpec,
  declared: readonly DashboardFilter[],
  values: DashboardFilterValues | undefined,
  /** Filter ids whose empty multi_select means "match nothing" (token-fixed filters). */
  emptyMeansNone: ReadonlySet<string> = new Set(),
): QuerySpec {
  if (!values) return spec;
  const extra: Filter[] = [];
  const byId = new Map(declared.map((f) => [f.id, f]));
  for (const [id, raw] of Object.entries(values)) {
    const def = byId.get(id);
    if (!def) throw invalid(`filterValues.${id}`, 'Unknown dashboard filter');
    const targets = def.targets.filter((t) => t.datasetId === spec.datasetId);
    for (const t of targets) {
      if (def.control === 'select') {
        if (typeof raw === 'object') throw invalid(`filterValues.${id}`, 'Expected a single value');
        extra.push({ field: t.field, op: 'eq', value: raw });
      } else if (def.control === 'multi_select') {
        if (!Array.isArray(raw)) throw invalid(`filterValues.${id}`, 'Expected a list of values');
        if (raw.length > 0) extra.push({ field: t.field, op: 'in', values: raw });
        // Not schema-valid on purpose: the compiler turns an empty `in` into a false predicate.
        else if (emptyMeansNone.has(id)) extra.push({ field: t.field, op: 'in', values: [] });
      } else {
        if (Array.isArray(raw) || typeof raw !== 'object') {
          throw invalid(`filterValues.${id}`, 'Expected a date range');
        }
        extra.push({ field: t.field, op: 'between', from: raw.from, to: raw.to });
      }
    }
  }
  const merged = [...spec.filters, ...extra];
  if (merged.length > MAX_MERGED_FILTERS) throw invalid('filters', 'Too many filters');
  return { ...spec, filters: merged };
}

/** Validates a spec against the stored dataset definition. */
export function validateQuery(
  spec: QuerySpec,
  dataset: Pick<Dataset, 'dimensions' | 'measures'>,
): void {
  const extra: ErrorDetail[] = [];
  const seen = new Set<string>();
  const dup = (path: string, field: string): void => {
    if (seen.has(field)) extra.push({ path, message: 'Field selected more than once' });
    seen.add(field);
  };
  spec.dimensions.forEach((d, i) => dup(`dimensions.${i}.field`, d.field));
  spec.measures.forEach((m, i) => dup(`measures.${i}`, m));

  const found = validateQuerySpecAgainstDataset(spec, dataset);
  const details = [...found.map((x) => ({ path: x.path, message: x.message })), ...extra];
  if (found.some((x) => x.code === 'unknown_field')) {
    throw new QueryEngineError('unknown_field', details);
  }
  if (details.length > 0) throw new QueryEngineError('invalid_query', details);
}

/** Checks that dashboard filter targets resolve to dimensions of known datasets. */
export function filterTargetIssues(
  filters: Dashboard['filters'],
  datasets: ReadonlyMap<string, Pick<Dataset, 'dimensions'>>,
): ErrorDetail[] {
  const out: ErrorDetail[] = [];
  filters.forEach((f, i) => {
    f.targets.forEach((t, j) => {
      const ds = datasets.get(t.datasetId);
      const dim = ds?.dimensions.find((d) => d.name === t.field);
      const path = `filters.${i}.targets.${j}`;
      if (!ds) out.push({ path, message: 'Unknown dataset' });
      else if (!dim) out.push({ path, message: 'Unknown dimension' });
      else if (f.control === 'date_range' && dim.type !== 'date' && dim.type !== 'datetime') {
        out.push({ path, message: 'date_range needs a date dimension' });
      }
    });
  });
  return out;
}
