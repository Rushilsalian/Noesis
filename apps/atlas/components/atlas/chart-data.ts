import type { QueryResult, TrendsResponse } from '@noesis/shared';
import type { ChartSpecInput } from '@noesis/charts';
import type { TrendMetric } from './metrics';
import { monthLabel } from './format';

const DATASET = '00000000-0000-4000-8000-000000000000';

const VALUE_FORMAT = { style: 'number', notation: 'indian', compact: false, decimals: 0 } as const;

export function trendSpec(type: 'bar' | 'line', title: string, multi: boolean): ChartSpecInput {
  return {
    type,
    title,
    viz: { stacked: false, horizontal: false, showLegend: multi, valueFormat: VALUE_FORMAT },
    query: {
      datasetId: DATASET,
      dimensions: multi ? [{ field: 'month' }, { field: 'micromarket' }] : [{ field: 'month' }],
      measures: ['count'],
      filters: [],
      sort: [],
      limit: 500,
    },
  };
}

const POINT_KEY: Record<TrendMetric, 'projectsRegistered' | 'unitsLaunched' | 'completionsDue'> = {
  projectsRegistered: 'projectsRegistered',
  unitsLaunched: 'unitsLaunched',
  completionsDue: 'completionsDue',
};

/**
 * Adapts trend series to the charts package result shape. One series gives a single measure line;
 * several give one line per micro-market (the second dimension splits series).
 */
export function trendResult(
  trends: TrendsResponse,
  metric: TrendMetric,
  label: string,
  names: ReadonlyMap<string, string>,
): QueryResult {
  const multi = trends.series.length > 1;
  const key = POINT_KEY[metric];
  const rows: QueryResult['rows'] = [];
  for (const s of trends.series) {
    const name = names.get(s.micromarketId) ?? 'Micro-market';
    for (const p of s.points) {
      rows.push(multi ? [monthLabel(p.month), name, p[key]] : [monthLabel(p.month), p[key]]);
    }
  }
  const columns: QueryResult['columns'] = [
    { key: 'month', label: 'Month', role: 'dimension', type: 'string' },
    ...(multi ? [{ key: 'micromarket', label: 'Micro-market', role: 'dimension' as const, type: 'string' as const }] : []),
    { key: 'count', label, role: 'measure', type: 'measure' },
  ];
  return { columns, rows, rowCount: rows.length, truncated: false, cache: 'bypass', durationMs: 0 };
}
