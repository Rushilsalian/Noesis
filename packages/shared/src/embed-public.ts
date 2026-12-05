import { z } from 'zod';
import { Uuid } from './common';
import { FieldName } from './datasource';
import { ChartPosition, ChartTitle, ChartType, VizOptions } from './chart';
import { DashboardFilter } from './dashboard';
import { DashboardFilterValues, FilterValue, Grain, QueryResult } from './query';

export const EmbedFilter = z.strictObject({
  id: FieldName,
  label: DashboardFilter.shape.label,
  control: DashboardFilter.shape.control,
  /** Present for fixed filters, which are shown read-only. */
  fixedValue: FilterValue.optional(),
});
export type EmbedFilter = z.infer<typeof EmbedFilter>;

/** Public chart description: no query, datasetId or field names. */
export const EmbedChart = z.strictObject({
  id: Uuid,
  title: ChartTitle,
  type: ChartType,
  viz: VizOptions,
  position: ChartPosition,
  /** Time grain of the chart's first date dimension (so the SDK formats month/quarter labels). */
  grain: Grain.optional(),
});
export type EmbedChart = z.infer<typeof EmbedChart>;

export const EmbedDashboard = z.strictObject({
  id: Uuid,
  name: z.string().min(1).max(120),
  publishedVersion: z.number().int().min(1),
  filters: z.array(EmbedFilter).max(8),
  charts: z.array(EmbedChart).max(24),
  prefetched: z.record(Uuid, QueryResult),
  /** True on Free/Atlas plans to display "Powered by Noesis"; false on paid Embed plans. */
  showBranding: z.boolean().optional(),
});
export type EmbedDashboard = z.infer<typeof EmbedDashboard>;

/**
 * Strict on purpose: `query`, `tenant` and `datasetId` keys are rejected as unknown keys.
 */
export const EmbedQueryRequest = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('chart'),
    chartId: Uuid,
    filterValues: DashboardFilterValues.optional(),
  }),
  z.strictObject({
    kind: z.literal('filter_options'),
    filterId: FieldName,
  }),
]);
export type EmbedQueryRequest = z.infer<typeof EmbedQueryRequest>;
