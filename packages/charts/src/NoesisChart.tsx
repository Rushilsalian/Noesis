'use client';

import { lazy, Suspense, type CSSProperties, type ReactNode } from 'react';
import type { QueryResult } from '@noesis/shared';
import type { ChartExportHandle } from './ChartCanvas';
import { ChartState } from './ChartState';
import { describeChart, type ChartSpecInput } from './options';
import { defaultTheme, type ChartTheme } from './theme';
import { KpiView, SR_ONLY, TableView } from './views';

// ECharts is only fetched when a canvas chart actually renders.
const loadCanvas = () => import('./ChartCanvas').then((m) => ({ default: m.ChartCanvas }));
const ChartCanvas = lazy(loadCanvas);

/**
 * Starts fetching the ECharts chunk without rendering anything. Call it as soon as a page knows it
 * will draw a canvas chart so the download overlaps the data request. Safe to call repeatedly: the
 * module is cached and `lazy` reuses the same import.
 */
export function preloadChartCanvas(): void {
  void loadCanvas().catch(() => undefined);
}

export interface NoesisChartProps {
  spec: ChartSpecInput;
  /** Undefined/null with no `loading` or `error` renders the empty state. */
  result?: QueryResult | null;
  theme?: ChartTheme;
  /** BCP 47 tag for UI text such as the truncated-row count. Number formats follow NumberFormat. */
  locale?: string;
  loading?: boolean;
  /** Message to show; the chart never fetches, so the caller owns error handling. */
  error?: string | null;
  onRetry?: () => void;
  /** Plot height in px or any CSS length. Default 280. */
  height?: number | string;
  className?: string;
  /** Receives an export handle (getDataURL) when the canvas chart is ready, null when it unmounts. */
  onChartReady?: (handle: ChartExportHandle | null) => void;
}

/** Renders any ChartSpec type with loading, error, empty and truncated states. */
export function NoesisChart({
  spec,
  result,
  theme = defaultTheme,
  locale,
  loading = false,
  error = null,
  onRetry,
  height = 280,
  className,
  onChartReady,
}: NoesisChartProps): ReactNode {
  const stateProps = { theme, height, ...(onRetry ? { onRetry } : {}) };
  let body: ReactNode;
  if (loading) {
    body = <ChartState kind="loading" {...stateProps} />;
  } else if (error !== null && error !== undefined) {
    body = <ChartState kind="error" message={error === '' ? 'This chart could not be loaded.' : error} {...stateProps} />;
  } else if (!result || result.rows.length === 0) {
    body = <ChartState kind="empty" {...stateProps} />;
  } else {
    const label = describeChart(spec, result);
    const view =
      spec.type === 'kpi' ? (
        <KpiView spec={spec} result={result} theme={theme} height={height} />
      ) : spec.type === 'table' ? (
        <TableView spec={spec} result={result} theme={theme} height={height} />
      ) : (
        <Suspense fallback={<ChartState kind="loading" {...stateProps} />}>
          <ChartCanvas spec={spec} result={result} theme={theme} height={height} ariaLabel={label} {...(onChartReady ? { onReady: onChartReady } : {})} />
        </Suspense>
      );
    body = (
      <>
        {result.truncated ? (
          <p
            role="status"
            style={{
              margin: '0 0 6px',
              fontFamily: theme.fontFamily,
              fontSize: 12,
              color: theme.muted,
            }}
          >
            Showing the first {result.rows.length.toLocaleString(locale)} rows. Narrow the filters to see everything.
          </p>
        ) : null}
        {view}
        <span style={SR_ONLY}>{label}</span>
      </>
    );
  }
  const wrap: CSSProperties = { position: 'relative', width: '100%', minWidth: 0 };
  return (
    <div className={className} style={wrap} data-chart-type={spec.type}>
      {body}
    </div>
  );
}
