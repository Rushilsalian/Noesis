import { z } from 'zod';
import { Uuid } from './common';
import { FieldName } from './datasource';
import { DEFAULT_NUMBER_FORMAT, NumberFormat } from './format';
import { QuerySpec } from './query';

export const ChartType = z.enum(['bar', 'line', 'area', 'pie', 'donut', 'kpi', 'table', 'combo']);
export type ChartType = z.infer<typeof ChartType>;

export const ComboSeries = z.strictObject({
  measure: FieldName,
  as: z.enum(['bar', 'line']),
  axis: z.enum(['left', 'right']),
});
export type ComboSeries = z.infer<typeof ComboSeries>;

export const VizOptions = z.strictObject({
  stacked: z.boolean().default(false),
  horizontal: z.boolean().default(false),
  showLegend: z.boolean().default(true),
  valueFormat: NumberFormat.default(DEFAULT_NUMBER_FORMAT),
  series: z.array(ComboSeries).max(6).optional(),
});
export type VizOptions = z.infer<typeof VizOptions>;

export const ChartPosition = z.strictObject({
  x: z.number().int().min(0).max(11),
  y: z.number().int().min(0),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1).max(24),
});
export type ChartPosition = z.infer<typeof ChartPosition>;

export const ChartTitle = z.string().trim().min(1).max(120);

const ChartBody = {
  datasetId: Uuid,
  title: ChartTitle,
  type: ChartType,
  query: QuerySpec,
  viz: VizOptions,
  position: ChartPosition,
};

interface ChartRefinable {
  datasetId: string;
  type: ChartType;
  query: QuerySpec;
  viz: VizOptions;
  position: ChartPosition;
}

/** Per-type shape limits and datasetId/query consistency. */
function refineChart(c: ChartRefinable, ctx: z.RefinementCtx): void {
  const add = (path: (string | number)[], message: string): void => {
    ctx.addIssue({ code: 'custom', path, message });
  };
  const nd = c.query.dimensions.length;
  const nm = c.query.measures.length;
  if (c.query.datasetId !== c.datasetId) {
    add(['query', 'datasetId'], 'query.datasetId must equal datasetId');
  }
  if (c.position.x + c.position.w > 12) add(['position', 'w'], 'Chart exceeds the 12-column grid');
  switch (c.type) {
    case 'pie':
    case 'donut':
      if (nd !== 1 || nm !== 1) add(['query'], 'Pie and donut charts need exactly 1 dimension and 1 measure');
      break;
    case 'kpi':
      if (nd !== 0 || nm !== 1) add(['query'], 'KPI charts need 0 dimensions and exactly 1 measure');
      break;
    case 'bar':
    case 'line':
    case 'area':
      if (nd < 1 || nd > 2 || nm < 1) add(['query'], 'Needs 1-2 dimensions and at least 1 measure');
      break;
    case 'combo':
      if (nd !== 1 || nm < 2) add(['query'], 'Combo charts need 1 dimension and at least 2 measures');
      break;
    case 'table':
      break;
  }
  if (c.type === 'combo') {
    if (!c.viz.series || c.viz.series.length === 0) {
      add(['viz', 'series'], 'Combo charts need series');
    } else {
      c.viz.series.forEach((s, i) => {
        if (!c.query.measures.includes(s.measure)) {
          add(['viz', 'series', i, 'measure'], 'Series measure not in query');
        }
      });
    }
  } else if (c.viz.series) {
    add(['viz', 'series'], 'series is only valid for combo charts');
  }
}

export const ChartSpec = z
  .strictObject({ id: Uuid, dashboardId: Uuid, ...ChartBody })
  .superRefine(refineChart);
export type ChartSpec = z.infer<typeof ChartSpec>;

export const CreateChartRequest = z.strictObject(ChartBody).superRefine(refineChart);
export type CreateChartRequest = z.infer<typeof CreateChartRequest>;

export const UpdateChartRequest = z.strictObject(ChartBody).superRefine(refineChart);
export type UpdateChartRequest = z.infer<typeof UpdateChartRequest>;

/** Maximum charts per dashboard. */
export const MAX_CHARTS = 24;

export const UpdateLayoutRequest = z.strictObject({
  items: z.array(z.strictObject({ id: Uuid, position: ChartPosition })).max(MAX_CHARTS),
  /** Optional optimistic-concurrency guard: the dashboard version the client last saw. */
  version: z.number().int().min(1).optional(),
});
export type UpdateLayoutRequest = z.infer<typeof UpdateLayoutRequest>;
