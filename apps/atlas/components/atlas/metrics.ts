import type { MicromarketSummaryRow } from '@noesis/shared';

export type MetricKey = 'projectsRegistered' | 'unitsLaunched' | 'completionsDue' | 'activeProjects';

export interface MetricDef {
  key: MetricKey;
  label: string;
  /** One-line explanation shown under the selector and in the panel. */
  help: string;
}

export const METRICS: readonly MetricDef[] = [
  {
    key: 'projectsRegistered',
    label: 'Projects registered',
    help: 'Projects whose registration date falls in the selected months.',
  },
  {
    key: 'unitsLaunched',
    label: 'Units launched',
    help: 'Units declared by projects registered in the selected months. Only projects that state units are counted.',
  },
  {
    key: 'completionsDue',
    label: 'Completions due',
    help: 'Projects whose proposed completion date (as currently registered) falls in the selected months.',
  },
  {
    key: 'activeProjects',
    label: 'Active projects',
    help: 'Projects matching the selected statuses, in any registration month.',
  },
];

export const DEFAULT_METRIC: MetricKey = 'projectsRegistered';

export function metricDef(key: MetricKey): MetricDef {
  return METRICS.find((m) => m.key === key) ?? (METRICS[0] as MetricDef);
}

export function metricOfRow(row: MicromarketSummaryRow, metric: MetricKey): number {
  switch (metric) {
    case 'projectsRegistered':
      return row.projectsRegistered;
    case 'unitsLaunched':
      return row.unitsLaunched;
    case 'completionsDue':
      return row.completionsDue;
    case 'activeProjects':
      return row.projectsTotal;
  }
}

/** Metrics that have a month-by-month series (active projects has none). */
export type TrendMetric = Exclude<MetricKey, 'activeProjects'>;

export const TREND_METRICS: readonly TrendMetric[] = ['projectsRegistered', 'unitsLaunched', 'completionsDue'];

/**
 * Status values as published by MahaRERA. The API contract bounds statuses to free text, so unknown
 * values still filter correctly; this list only seeds the selector.
 */
export const STATUS_OPTIONS: readonly string[] = ['Registered', 'Ongoing', 'Completed', 'Lapsed', 'Revoked'];

export const MAHARERA_HOME_URL = 'https://maharera.maharashtra.gov.in';

export const BOUNDARY_ATTRIBUTION = 'Micro-market boundaries: Noesis, derived from OSM, ODbL';
export const COMPLETION_COPY = 'Proposed completion date (as currently registered). Revisions move projects between months.';
