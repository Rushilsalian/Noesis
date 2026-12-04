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
    label: 'Mapped features',
    help: 'OpenStreetMap features whose last mapped/updated date falls in the selected months.',
  },
  {
    key: 'unitsLaunched',
    label: 'Tagged flats',
    help: 'Flats explicitly tagged (building:flats) on mapped OpenStreetMap buildings in the selected months.',
  },
  {
    key: 'completionsDue',
    label: 'Dated start / built',
    help: 'OpenStreetMap features with a tagged start_date falling in the selected months.',
  },
  {
    key: 'activeProjects',
    label: 'Total features',
    help: 'Mapped OpenStreetMap features matching the selected categories across all dates.',
  },
];

export const DEFAULT_METRIC: MetricKey = 'activeProjects';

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

/** OpenStreetMap feature categories mapped into `noesis_atlas_projects.status`. */
export const STATUS_OPTIONS: readonly string[] = [
  'Apartments',
  'Residential',
  'Under Construction',
  'Commercial',
  'Transit Hub',
];

export const OSM_HOME_URL = 'https://www.openstreetmap.org';

export const BOUNDARY_ATTRIBUTION = 'Micro-market boundaries: Noesis, derived from OSM, ODbL';
export const COMPLETION_COPY =
  'Dates reflect OpenStreetMap last mapped/updated timestamps or tagged start_date (not official permits or transactions).';
