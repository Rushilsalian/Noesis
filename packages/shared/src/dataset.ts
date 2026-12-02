import { z } from 'zod';
import { Uuid } from './common';
import { ColumnName, FieldName, TableRef } from './datasource';
import { DEFAULT_NUMBER_FORMAT, NumberFormat } from './format';

export const DimensionType = z.enum(['string', 'number', 'date', 'datetime', 'boolean']);
export type DimensionType = z.infer<typeof DimensionType>;

export const Dimension = z.strictObject({
  name: FieldName,
  label: z.string().trim().min(1).max(80),
  column: ColumnName,
  type: DimensionType,
});
export type Dimension = z.infer<typeof Dimension>;

export const MeasureAgg = z.enum(['count', 'count_distinct', 'sum', 'avg', 'min', 'max']);
export type MeasureAgg = z.infer<typeof MeasureAgg>;

export const Measure = z
  .strictObject({
    name: FieldName,
    label: z.string().trim().min(1).max(80),
    agg: MeasureAgg,
    column: ColumnName.nullable(),
    format: NumberFormat.default(DEFAULT_NUMBER_FORMAT),
  })
  .superRefine((m, ctx) => {
    if (m.agg !== 'count' && m.column === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['column'],
        message: 'column is required unless agg is "count"',
      });
    }
  });
export type Measure = z.infer<typeof Measure>;

export const TenantColumnType = z.enum(['string', 'integer', 'uuid']);
export type TenantColumnType = z.infer<typeof TenantColumnType>;

/**
 * A `demo` datasource connects as a role that can also read shared catalogs, so datasets on it
 * are pinned to exactly these two tables. Comparison is exact (case-sensitive, no quoting, no
 * trimming): anything else is rejected.
 */
export const DEMO_SOURCE_TABLES = [
  { schema: 'public', table: 'noesis_demo_customers' },
  { schema: 'public', table: 'noesis_demo_orders' },
] as const;

export function isAllowedDemoSource(source: { schema: string; table: string }): boolean {
  return DEMO_SOURCE_TABLES.some((t) => t.schema === source.schema && t.table === source.table);
}

/** True when the source is acceptable for the datasource type (only `demo` is restricted). */
export function isDatasetSourceAllowed(
  datasourceType: string,
  source: { schema: string; table: string },
): boolean {
  return datasourceType !== 'demo' || isAllowedDemoSource(source);
}

export const DatasetName =z.string().trim().min(1).max(120);

const DatasetShape = {
  datasourceId: Uuid,
  name: DatasetName,
  source: TableRef,
  dimensions: z.array(Dimension).max(100),
  measures: z.array(Measure).max(50),
  tenantColumn: ColumnName.nullable(),
  tenantColumnType: TenantColumnType.nullable(),
  embeddable: z.boolean(),
  cacheTtlSeconds: z.number().int().min(0).max(86400).default(600),
};

interface DatasetRefinable {
  dimensions: { name: string }[];
  measures: { name: string }[];
  tenantColumn: string | null;
  tenantColumnType: string | null;
  embeddable: boolean;
}

function refineDataset(d: DatasetRefinable, ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  const check = (kind: 'dimensions' | 'measures', items: { name: string }[]): void => {
    items.forEach((it, i) => {
      if (seen.has(it.name)) {
        ctx.addIssue({ code: 'custom', path: [kind, i, 'name'], message: 'Duplicate field name' });
      }
      seen.add(it.name);
    });
  };
  check('dimensions', d.dimensions);
  check('measures', d.measures);
  if (d.embeddable && (d.tenantColumn === null || d.tenantColumnType === null)) {
    ctx.addIssue({
      code: 'custom',
      path: ['embeddable'],
      message: 'An embeddable dataset requires tenantColumn and tenantColumnType',
    });
  }
  if ((d.tenantColumn === null) !== (d.tenantColumnType === null)) {
    ctx.addIssue({
      code: 'custom',
      path: ['tenantColumnType'],
      message: 'tenantColumn and tenantColumnType must be set together',
    });
  }
}

export const Dataset = z
  .strictObject({
    id: Uuid,
    workspaceId: Uuid,
    ...DatasetShape,
    version: z.number().int().min(1),
  })
  .superRefine(refineDataset);
export type Dataset = z.infer<typeof Dataset>;

/** There is no `sourceKind` input: custom-SQL datasets are not accepted in Phase 2. */
export const CreateDatasetRequest = z
  .strictObject({ workspaceId: Uuid, ...DatasetShape })
  .superRefine(refineDataset);
export type CreateDatasetRequest = z.infer<typeof CreateDatasetRequest>;

/**
 * Partial update; `version` is required for optimistic concurrency. The merged dataset
 * must be re-validated with `Dataset` server-side (cross-field rules need the stored row).
 */
export const UpdateDatasetRequest = z.strictObject({
  version: z.number().int().min(1),
  name: DatasetShape.name.optional(),
  source: DatasetShape.source.optional(),
  dimensions: DatasetShape.dimensions.optional(),
  measures: DatasetShape.measures.optional(),
  tenantColumn: DatasetShape.tenantColumn.optional(),
  tenantColumnType: DatasetShape.tenantColumnType.optional(),
  embeddable: DatasetShape.embeddable.optional(),
  cacheTtlSeconds: DatasetShape.cacheTtlSeconds.optional(),
});
export type UpdateDatasetRequest = z.infer<typeof UpdateDatasetRequest>;
