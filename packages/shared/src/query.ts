import { z } from 'zod';
import { Uuid } from './common';
import { FieldName } from './datasource';
import { DimensionType, type Dataset } from './dataset';

export const Grain = z.enum(['day', 'week', 'month', 'quarter', 'year']);
export type Grain = z.infer<typeof Grain>;

export const Scalar = z.union([z.string().max(500), z.number().finite(), z.boolean()]);
export type Scalar = z.infer<typeof Scalar>;

export const IsoDate = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);
export type IsoDate = z.infer<typeof IsoDate>;

const Bound = z.union([z.number().finite(), IsoDate]);

export const Filter = z.discriminatedUnion('op', [
  z.strictObject({ field: FieldName, op: z.literal('eq'), value: Scalar }),
  z.strictObject({ field: FieldName, op: z.literal('neq'), value: Scalar }),
  z.strictObject({ field: FieldName, op: z.literal('in'), values: z.array(Scalar).min(1).max(100) }),
  z.strictObject({ field: FieldName, op: z.literal('not_in'), values: z.array(Scalar).min(1).max(100) }),
  z.strictObject({ field: FieldName, op: z.literal('gt'), value: Bound }),
  z.strictObject({ field: FieldName, op: z.literal('gte'), value: Bound }),
  z.strictObject({ field: FieldName, op: z.literal('lt'), value: Bound }),
  z.strictObject({ field: FieldName, op: z.literal('lte'), value: Bound }),
  z.strictObject({ field: FieldName, op: z.literal('between'), from: Bound, to: Bound }),
  z.strictObject({ field: FieldName, op: z.literal('is_null') }),
  z.strictObject({ field: FieldName, op: z.literal('not_null') }),
  z.strictObject({ field: FieldName, op: z.literal('contains'), value: z.string().max(200) }),
]);
export type Filter = z.infer<typeof Filter>;

export const QueryDimension = z.strictObject({ field: FieldName, grain: Grain.optional() });
export type QueryDimension = z.infer<typeof QueryDimension>;

export const SortSpec = z.strictObject({ field: FieldName, dir: z.enum(['asc', 'desc']) });
export type SortSpec = z.infer<typeof SortSpec>;

export const MAX_QUERY_LIMIT = 5000;
/** The tenant list endpoint returns at most this many distinct values. */
export const TENANT_LIST_CAP = 100;

/**
 * Strict: there is deliberately NO tenant field. A `tenant` key (or any extra key) is
 * rejected; the tenant filter is injected server-side from the session or verified token.
 * Field existence and grain validity are checked against the dataset by
 * `validateQuerySpecAgainstDataset`.
 */
export const QuerySpec = z
  .strictObject({
    datasetId: Uuid,
    dimensions: z.array(QueryDimension).max(3).default([]),
    measures: z.array(FieldName).max(6).default([]),
    filters: z.array(Filter).max(10).default([]),
    sort: z.array(SortSpec).max(3).default([]),
    limit: z.number().int().min(1).max(MAX_QUERY_LIMIT).default(500),
  })
  .superRefine((q, ctx) => {
    if (q.dimensions.length === 0 && q.measures.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['measures'],
        message: 'At least one dimension or measure is required',
      });
    }
  });
export type QuerySpec = z.infer<typeof QuerySpec>;

export const CellValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export type CellValue = z.infer<typeof CellValue>;

export const ResultColumn = z.strictObject({
  key: FieldName,
  label: z.string(),
  role: z.enum(['dimension', 'measure']),
  type: z.union([DimensionType, z.literal('measure')]),
});
export type ResultColumn = z.infer<typeof ResultColumn>;

/** Decimals/bigints beyond MAX_SAFE_INTEGER are strings; dates are ISO strings (UTC). */
export const QueryResult = z.strictObject({
  columns: z.array(ResultColumn),
  rows: z.array(z.array(CellValue)),
  rowCount: z.number().int().min(0),
  truncated: z.boolean(),
  cache: z.enum(['hit', 'miss', 'bypass']),
  durationMs: z.number().min(0),
});
export type QueryResult = z.infer<typeof QueryResult>;

/** Console-only preview scoping (never part of QuerySpec). */
export const PreviewTenant = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('value'),
    value: z.union([z.string().max(500), z.number().finite()]),
  }),
  z.strictObject({ mode: z.literal('all') }),
]);
export type PreviewTenant = z.infer<typeof PreviewTenant>;

export const CacheMode = z.enum(['default', 'bypass']);
export type CacheMode = z.infer<typeof CacheMode>;

export const DateRangeValue = z.strictObject({ from: IsoDate, to: IsoDate });
export const FilterValue = z.union([Scalar, z.array(Scalar).max(100), DateRangeValue]);
export const DashboardFilterValues = z.record(FieldName, FilterValue);
export type DashboardFilterValues = z.infer<typeof DashboardFilterValues>;

export const PreviewQueryRequest = z.strictObject({
  workspaceId: Uuid,
  query: QuerySpec,
  filterValues: DashboardFilterValues.optional(),
  previewTenant: PreviewTenant,
  cache: CacheMode.default('default'),
});
export type PreviewQueryRequest = z.infer<typeof PreviewQueryRequest>;

export const ChartQueryRequest = z.strictObject({
  chartId: Uuid,
  filterValues: DashboardFilterValues.optional(),
  previewTenant: PreviewTenant,
  cache: CacheMode.default('default'),
});
export type ChartQueryRequest = z.infer<typeof ChartQueryRequest>;

export interface QueryValidationIssue {
  path: string;
  code: 'unknown_field' | 'invalid_query';
  message: string;
}

/**
 * Pure dataset-aware check: field resolution, grain only on date/datetime dimensions,
 * sort fields must be selected, filters reference dimensions only, op/type compatibility.
 * The query engine runs it server-side; exported so the UI can pre-validate.
 */
export function validateQuerySpecAgainstDataset(
  spec: QuerySpec,
  dataset: Pick<Dataset, 'dimensions' | 'measures'>,
): QueryValidationIssue[] {
  const issues: QueryValidationIssue[] = [];
  const dims = new Map(dataset.dimensions.map((d) => [d.name, d]));
  const measures = new Set(dataset.measures.map((m) => m.name));

  spec.dimensions.forEach((qd, i) => {
    const d = dims.get(qd.field);
    if (!d) {
      issues.push({ path: `dimensions.${i}.field`, code: 'unknown_field', message: 'Unknown dimension' });
    } else if (qd.grain && d.type !== 'date' && d.type !== 'datetime') {
      issues.push({
        path: `dimensions.${i}.grain`,
        code: 'invalid_query',
        message: 'grain requires a date dimension',
      });
    }
  });
  spec.measures.forEach((m, i) => {
    if (!measures.has(m)) {
      issues.push({ path: `measures.${i}`, code: 'unknown_field', message: 'Unknown measure' });
    }
  });
  const selected = new Set([...spec.dimensions.map((d) => d.field), ...spec.measures]);
  spec.sort.forEach((s, i) => {
    if (!dims.has(s.field) && !measures.has(s.field)) {
      issues.push({ path: `sort.${i}.field`, code: 'unknown_field', message: 'Unknown field' });
    } else if (!selected.has(s.field)) {
      issues.push({ path: `sort.${i}.field`, code: 'invalid_query', message: 'Sort field must be selected' });
    }
  });
  spec.filters.forEach((f, i) => {
    const d = dims.get(f.field);
    if (!d) {
      const isMeasure = measures.has(f.field);
      issues.push({
        path: `filters.${i}.field`,
        code: isMeasure ? 'invalid_query' : 'unknown_field',
        message: isMeasure ? 'Filters apply to dimensions only' : 'Unknown dimension',
      });
      return;
    }
    const temporal = d.type === 'date' || d.type === 'datetime';
    const isRange =
      f.op === 'gt' || f.op === 'gte' || f.op === 'lt' || f.op === 'lte' || f.op === 'between';
    if (isRange && d.type !== 'number' && !temporal) {
      issues.push({
        path: `filters.${i}.op`,
        code: 'invalid_query',
        message: 'Range operators need a number or date dimension',
      });
    }
    if (f.op === 'contains' && d.type !== 'string') {
      issues.push({
        path: `filters.${i}.op`,
        code: 'invalid_query',
        message: 'contains needs a string dimension',
      });
    }
  });
  return issues;
}
