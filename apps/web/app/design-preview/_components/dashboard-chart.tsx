'use client';

import { useMemo, type ReactNode } from 'react';
import { BarChart, LineChart, type ChartTheme } from '@noesis/charts';
import type { QueryResult } from '@noesis/shared';
import type { ChartSpecInput } from '@noesis/charts';

type Palette = readonly [string, string, string, string, string, string, string, string];

export interface ChartColors {
  palette: Palette;
  text: string;
  muted: string;
  grid: string;
  background: string;
  radius: number;
  fontFamily: string;
}

const DATASET = '00000000-0000-4000-8000-000000000001';
const MONTHS = ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01', '2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01'];

const measure = (key: string, label: string) => ({ key, label, role: 'measure' as const, type: 'measure' as const });

const VIEWERS: QueryResult = {
  columns: [
    { key: 'month', label: 'Month', role: 'dimension', type: 'date' },
    measure('clinics', 'Clinics'),
    measure('schools', 'Schools'),
    measure('logistics', 'Logistics'),
  ],
  rows: MONTHS.map((m, i) => [m, 4200 + i * 410 + (i % 3) * 180, 2600 + i * 260 + (i % 2) * 220, 1500 + i * 190 + (i % 4) * 90]),
  rowCount: MONTHS.length,
  truncated: false,
  cache: 'hit',
  durationMs: 14,
};

const QUERIES: QueryResult = {
  columns: [
    { key: 'quarter', label: 'Quarter', role: 'dimension', type: 'string' },
    measure('postgres', 'PostgreSQL'),
    measure('mysql', 'MySQL'),
    measure('sqlserver', 'SQL Server'),
    measure('cached', 'Cache hits'),
  ],
  rows: [
    ['Q1', 182, 64, 41, 120],
    ['Q2', 210, 72, 58, 164],
    ['Q3', 246, 81, 77, 211],
    ['Q4', 289, 90, 96, 268],
  ],
  rowCount: 4,
  truncated: false,
  cache: 'hit',
  durationMs: 9,
};

const COMPACT = { style: 'number', notation: 'international', compact: true, decimals: 1 } as const;
const VIZ = { stacked: false, horizontal: false, showLegend: true, valueFormat: COMPACT };

const LINE_SPEC: ChartSpecInput = {
  type: 'line',
  title: 'Monthly active viewers by segment',
  query: { datasetId: DATASET, dimensions: [{ field: 'month', grain: 'month' }], measures: ['clinics', 'schools', 'logistics'], filters: [], sort: [], limit: 500 },
  viz: VIZ,
};

const BAR_SPEC: ChartSpecInput = {
  type: 'bar',
  title: 'Queries by connector (thousands)',
  query: { datasetId: DATASET, dimensions: [{ field: 'quarter' }], measures: ['postgres', 'mysql', 'sqlserver', 'cached'], filters: [], sort: [], limit: 500 },
  viz: { ...VIZ, stacked: true },
};

/** Real @noesis/charts (ECharts) render with a concrete per-direction theme. */
export function DashboardChart({ kind, colors }: { kind: 'line' | 'bar'; colors: ChartColors }): ReactNode {
  const theme = useMemo<ChartTheme>(
    () => ({
      palette: colors.palette,
      fontFamily: colors.fontFamily,
      text: colors.text,
      muted: colors.muted,
      grid: colors.grid,
      background: colors.background,
      radius: colors.radius,
    }),
    [colors],
  );
  return kind === 'line' ? (
    <LineChart spec={LINE_SPEC} result={VIEWERS} theme={theme} height={260} locale="en-IN" />
  ) : (
    <BarChart spec={BAR_SPEC} result={QUERIES} theme={theme} height={260} locale="en-IN" />
  );
}
