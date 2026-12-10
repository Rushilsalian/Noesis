import { z } from 'zod';
import {
  Dashboard,
  Dataset,
  DatasourceSummary,
  GenerateDashboardResponse,
  QueryResult,
  ReportDelivery,
  ReportSchedule,
  ReportScheduleListResponse,
  SchemaResponse,
  TestDatasourceResponse,
} from '@noesis/shared';
import { call, type ApiResult } from './api';
import { extractVersion } from './dashboard-logic';

/**
 * Typed wrappers over the v1 routes (spec section 6). List/item bodies may be `{ key: ... }`
 * envelopes or bare; both are accepted. Every success body is validated with shared schemas.
 */

export const DashboardListItem = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  status: z.enum(['draft', 'published']),
  version: z.number().int(),
  publishedAt: z.string().nullable().optional(),
  charts: z.array(z.unknown()).optional(),
  chartCount: z.number().int().optional(),
});
export type DashboardListItem = z.infer<typeof DashboardListItem>;

const IdOnly = z.object({ id: z.uuid() });

const Tenants = z.union([
  z.array(z.union([z.string(), z.number()])),
  z.object({ values: z.array(z.union([z.string(), z.number()])), truncated: z.boolean().optional() }).transform((v) => v.values),
]);

const q = (workspaceId: string): string => `?workspaceId=${encodeURIComponent(workspaceId)}`;

export const datasourcesApi = {
  list: (ws: string): Promise<ApiResult<DatasourceSummary[]>> =>
    call(`/api/v1/datasources${q(ws)}`, { schema: z.array(DatasourceSummary), key: 'datasources' }),
  get: (id: string): Promise<ApiResult<DatasourceSummary>> =>
    call(`/api/v1/datasources/${id}`, { schema: DatasourceSummary, key: 'datasource' }),
  create: (body: unknown): Promise<ApiResult<DatasourceSummary>> =>
    call('/api/v1/datasources', { method: 'POST', body, schema: DatasourceSummary, key: 'datasource' }),
  update: (id: string, body: unknown): Promise<ApiResult<DatasourceSummary>> =>
    call(`/api/v1/datasources/${id}`, { method: 'PATCH', body, schema: DatasourceSummary, key: 'datasource' }),
  remove: (id: string): Promise<ApiResult<undefined>> => call(`/api/v1/datasources/${id}`, { method: 'DELETE' }),
  test: (id: string): Promise<ApiResult<TestDatasourceResponse>> =>
    call(`/api/v1/datasources/${id}/test`, { method: 'POST', body: {}, schema: TestDatasourceResponse }),
  schema: (id: string): Promise<ApiResult<SchemaResponse>> =>
    call(`/api/v1/datasources/${id}/schema`, { schema: SchemaResponse }),
};

export const datasetsApi = {
  list: (ws: string): Promise<ApiResult<Dataset[]>> =>
    call(`/api/v1/datasets${q(ws)}`, { schema: z.array(Dataset), key: 'datasets' }),
  get: (id: string): Promise<ApiResult<Dataset>> =>
    call(`/api/v1/datasets/${id}`, { schema: Dataset, key: 'dataset' }),
  create: (body: unknown): Promise<ApiResult<Dataset>> =>
    call('/api/v1/datasets', { method: 'POST', body, schema: Dataset, key: 'dataset' }),
  update: (id: string, body: unknown): Promise<ApiResult<Dataset>> =>
    call(`/api/v1/datasets/${id}`, { method: 'PATCH', body, schema: Dataset, key: 'dataset' }),
  remove: (id: string): Promise<ApiResult<undefined>> => call(`/api/v1/datasets/${id}`, { method: 'DELETE' }),
  tenants: (id: string): Promise<ApiResult<(string | number)[]>> =>
    call(`/api/v1/datasets/${id}/tenants`, { schema: Tenants, key: 'values' }),
};

/** Lenient: yields the new dashboard version when the server returns one, else undefined. */
const NewVersion = z.unknown().transform((body) => extractVersion(body));

export const dashboardsApi = {
  list: (ws: string): Promise<ApiResult<DashboardListItem[]>> =>
    call(`/api/v1/dashboards${q(ws)}`, { schema: z.array(DashboardListItem), key: 'dashboards' }),
  get: (id: string): Promise<ApiResult<Dashboard>> =>
    call(`/api/v1/dashboards/${id}`, { schema: Dashboard, key: 'dashboard' }),
  create: (body: unknown): Promise<ApiResult<{ id: string }>> =>
    call('/api/v1/dashboards', { method: 'POST', body, schema: IdOnly.passthrough(), key: 'dashboard' }),
  update: (id: string, body: unknown): Promise<ApiResult<undefined>> =>
    call(`/api/v1/dashboards/${id}`, { method: 'PATCH', body }),
  remove: (id: string): Promise<ApiResult<undefined>> => call(`/api/v1/dashboards/${id}`, { method: 'DELETE' }),
  addChart: (id: string, body: unknown): Promise<ApiResult<number | undefined>> =>
    call(`/api/v1/dashboards/${id}/charts`, { method: 'POST', body, schema: NewVersion }),
  updateChart: (id: string, chartId: string, body: unknown): Promise<ApiResult<number | undefined>> =>
    call(`/api/v1/dashboards/${id}/charts/${chartId}`, { method: 'PATCH', body, schema: NewVersion }),
  removeChart: (id: string, chartId: string): Promise<ApiResult<number | undefined>> =>
    call(`/api/v1/dashboards/${id}/charts/${chartId}`, { method: 'DELETE', schema: NewVersion }),
  layout: (id: string, body: unknown): Promise<ApiResult<number | undefined>> =>
    call(`/api/v1/dashboards/${id}/layout`, { method: 'PUT', body, schema: NewVersion }),
  publish: (id: string): Promise<ApiResult<undefined>> =>
    call(`/api/v1/dashboards/${id}/publish`, { method: 'POST', body: {} }),
  unpublish: (id: string): Promise<ApiResult<undefined>> =>
    call(`/api/v1/dashboards/${id}/unpublish`, { method: 'POST', body: {} }),
  generate: (body: unknown): Promise<ApiResult<GenerateDashboardResponse>> =>
    call('/api/v1/dashboards/generate', { method: 'POST', body, schema: GenerateDashboardResponse }),
};

export const schedulesApi = {
  list: (dashboardId: string): Promise<ApiResult<ReportScheduleListResponse>> =>
    call(`/api/v1/dashboards/${dashboardId}/schedules`, { schema: ReportScheduleListResponse }),
  create: (dashboardId: string, body: unknown): Promise<ApiResult<ReportSchedule>> =>
    call(`/api/v1/dashboards/${dashboardId}/schedules`, { method: 'POST', body, schema: ReportSchedule }),
  update: (dashboardId: string, scheduleId: string, body: unknown): Promise<ApiResult<ReportSchedule>> =>
    call(`/api/v1/dashboards/${dashboardId}/schedules/${scheduleId}`, { method: 'PATCH', body, schema: ReportSchedule }),
  remove: (dashboardId: string, scheduleId: string): Promise<ApiResult<undefined>> =>
    call(`/api/v1/dashboards/${dashboardId}/schedules/${scheduleId}`, { method: 'DELETE' }),
  runNow: (dashboardId: string, scheduleId: string): Promise<ApiResult<ReportDelivery>> =>
    call(`/api/v1/dashboards/${dashboardId}/schedules/${scheduleId}/run`, { method: 'POST', body: {}, schema: ReportDelivery }),
};

export const queryApi = {
  preview: (body: unknown, signal?: AbortSignal | undefined): Promise<ApiResult<QueryResult>> =>
    call('/api/v1/query/preview', { method: 'POST', body, schema: QueryResult, signal }),
  chart: (body: unknown, signal?: AbortSignal | undefined): Promise<ApiResult<QueryResult>> =>
    call('/api/v1/query/chart', { method: 'POST', body, schema: QueryResult, signal }),
};
