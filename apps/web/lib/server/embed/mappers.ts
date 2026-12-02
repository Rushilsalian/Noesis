import { z } from 'zod';
import type { Json, TablesInsert } from '@noesis/db/types';
import {
  ChartSpec,
  Dashboard,
  Dataset,
  TableRef,
  type CreateChartRequest,
  type CreateDatasetRequest,
} from '@noesis/shared';

/** Columns selected from noesis_datasets (new Phase 2 columns included). */
export const DATASET_COLUMNS =
  'id, workspace_id, datasource_id, name, source_kind, source_ref, tenant_column, tenant_column_type, dimensions, measures, embeddable, cache_ttl_seconds, version';
export const DASHBOARD_COLUMNS =
  'id, workspace_id, name, slug, status, version, published_at, filters, published_version';
export const CHART_COLUMNS =
  'id, dashboard_id, workspace_id, dataset_id, title, chart_type, query_spec, viz_options, position, created_at';

const DatasetRow = z.object({
  id: z.string(),
  workspace_id: z.string(),
  datasource_id: z.string(),
  name: z.string(),
  source_ref: z.string(),
  tenant_column: z.string().nullable(),
  tenant_column_type: z.string().nullable(),
  dimensions: z.unknown(),
  measures: z.unknown(),
  embeddable: z.boolean(),
  cache_ttl_seconds: z.number(),
  version: z.number(),
});

export function rowToDataset(row: unknown): Dataset | null {
  const r = DatasetRow.safeParse(row);
  if (!r.success) return null;
  let source: unknown;
  try {
    source = JSON.parse(r.data.source_ref);
  } catch {
    return null;
  }
  const parsed = Dataset.safeParse({
    id: r.data.id,
    workspaceId: r.data.workspace_id,
    datasourceId: r.data.datasource_id,
    name: r.data.name,
    source: TableRef.safeParse(source).success ? source : null,
    dimensions: r.data.dimensions,
    measures: r.data.measures,
    tenantColumn: r.data.tenant_column,
    tenantColumnType: r.data.tenant_column_type,
    embeddable: r.data.embeddable,
    cacheTtlSeconds: r.data.cache_ttl_seconds,
    version: r.data.version,
  });
  return parsed.success ? parsed.data : null;
}

export function datasetToRow(
  d: Omit<CreateDatasetRequest, 'workspaceId'> & { workspaceId: string },
): TablesInsert<'noesis_datasets'> {
  return {
    workspace_id: d.workspaceId,
    datasource_id: d.datasourceId,
    name: d.name,
    source_kind: 'table',
    source_ref: JSON.stringify(d.source),
    tenant_column: d.tenantColumn,
    tenant_column_type: d.tenantColumnType,
    dimensions: d.dimensions as unknown as NonNullable<Json>,
    measures: d.measures as unknown as NonNullable<Json>,
    embeddable: d.embeddable,
    cache_ttl_seconds: d.cacheTtlSeconds,
  };
}

const ChartRow = z.object({
  id: z.string(),
  dashboard_id: z.string(),
  dataset_id: z.string(),
  title: z.string(),
  chart_type: z.string(),
  query_spec: z.unknown(),
  viz_options: z.unknown(),
  position: z.unknown(),
});

export function rowToChart(row: unknown): ChartSpec | null {
  const r = ChartRow.safeParse(row);
  if (!r.success) return null;
  const parsed = ChartSpec.safeParse({
    id: r.data.id,
    dashboardId: r.data.dashboard_id,
    datasetId: r.data.dataset_id,
    title: r.data.title,
    type: r.data.chart_type,
    query: r.data.query_spec,
    viz: r.data.viz_options,
    position: r.data.position,
  });
  return parsed.success ? parsed.data : null;
}

export function chartToRow(
  workspaceId: string,
  dashboardId: string,
  c: CreateChartRequest,
): TablesInsert<'noesis_charts'> {
  return {
    workspace_id: workspaceId,
    dashboard_id: dashboardId,
    dataset_id: c.datasetId,
    title: c.title,
    chart_type: c.type,
    query_spec: c.query as unknown as NonNullable<Json>,
    viz_options: c.viz as unknown as NonNullable<Json>,
    position: c.position as unknown as NonNullable<Json>,
  };
}

const DashboardRow = z.object({
  id: z.string(),
  workspace_id: z.string(),
  name: z.string(),
  slug: z.string(),
  status: z.string(),
  version: z.number(),
  published_at: z.string().nullable(),
  filters: z.unknown(),
});

export function rowToDashboard(row: unknown, charts: ChartSpec[]): Dashboard | null {
  const r = DashboardRow.safeParse(row);
  if (!r.success) return null;
  const parsed = Dashboard.safeParse({
    id: r.data.id,
    workspaceId: r.data.workspace_id,
    name: r.data.name,
    slug: r.data.slug,
    status: r.data.status,
    version: r.data.version,
    publishedAt: r.data.published_at ? new Date(r.data.published_at).toISOString() : null,
    filters: r.data.filters,
    charts,
  });
  return parsed.success ? parsed.data : null;
}

/** List item: dashboard without charts (charts are fetched with GET /dashboards/:id). */
export const DashboardListItem = Dashboard.omit({ charts: true });
export type DashboardListItem = z.infer<typeof DashboardListItem>;

export function rowToDashboardListItem(row: unknown): DashboardListItem | null {
  const d = rowToDashboard(row, []);
  if (!d) return null;
  const { charts: _charts, ...rest } = d;
  void _charts;
  return rest;
}
