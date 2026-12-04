'use client';

import { useRef, useState, type ReactNode } from 'react';
import { NoesisChart } from '@noesis/charts';
import type { ChartSpec, DashboardFilterValues, PreviewTenant, QueryResult } from '@noesis/shared';
import { describeError } from './api';
import { cacheModeFor } from './dashboard-logic';
import { Button } from '@noesis/ui/components/button';
import { GripVertical } from 'lucide-react';
import { dangerButton, useChartTheme } from './console-ui';
import { queryApi } from './resources';
import { tenantKey } from './tenant-picker';
import { useKeyedQuery } from './use-resource';

/** One saved chart: runs POST /query/chart and renders the result with all states. */
export function ChartCard({
  chart,
  tenant,
  filterValues,
  nonce,
  heightPx,
  editable,
  onEdit,
  onRemove,
}: {
  chart: ChartSpec;
  tenant: PreviewTenant | null;
  filterValues: DashboardFilterValues;
  /** Bumped by the Refresh button; non-zero bypasses the cache. */
  nonce: number;
  heightPx: number;
  editable: boolean;
  onEdit?: () => void;
  onRemove?: () => void;
}): ReactNode {
  const theme = useChartTheme();
  const [retry, setRetry] = useState(0);
  // The Refresh/Retry bypass applies to the fetch it triggers only; later fetches use the cache.
  const consumed = useRef({ nonce, retry: 0 });
  const key =
    tenant === null
      ? null
      : JSON.stringify([chart.id, chart.type, chart.query, filterValues, tenantKey(tenant), nonce, retry]);
  const q = useKeyedQuery<QueryResult>(key, (signal) => {
    const cache = cacheModeFor({ nonce, retry }, consumed.current);
    consumed.current = cache.consumed;
    return queryApi.chart(
      {
        chartId: chart.id,
        ...(Object.keys(filterValues).length > 0 ? { filterValues } : {}),
        previewTenant: tenant,
        cache: cache.mode,
      },
      signal,
    );
  });
  const result = q.data;
  const loading = q.phase === 'loading';
  const error = q.error ? describeError(q.error) : null;

  return (
    <article
      data-testid="chart-card"
      data-chart-id={chart.id}
      data-chart-type={chart.type}
      aria-label={chart.title}
      className="flex h-full flex-col overflow-hidden rounded-lg border bg-card shadow-sm"
    >
      <header className="flex min-h-11 items-center justify-between gap-2 border-b px-3 py-1.5">
        <h3
          className={`flex min-w-0 items-center gap-1 truncate text-sm font-medium text-foreground ${editable ? 'chart-drag-handle cursor-move' : ''}`}
          title={chart.title}
        >
          {editable ? <GripVertical aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /> : null}
          <span className="truncate">{chart.title}</span>
        </h3>
        {editable ? (
          <div className="flex shrink-0 items-center gap-1">
            <Button type="button" variant="outline" size="sm" onClick={onEdit} data-testid="edit-chart" aria-label={`Edit ${chart.title}`}>
              Edit
            </Button>
            <button type="button" onClick={onRemove} className={dangerButton} data-testid="remove-chart" aria-label={`Remove ${chart.title}`}>
              Remove
            </button>
          </div>
        ) : null}
      </header>
      <div className="min-h-0 flex-1 p-2" data-testid="chart-body">
        {tenant === null ? (
          <p className="p-4 text-muted-foreground">Pick a tenant to preview this chart.</p>
        ) : (
          <NoesisChart
            spec={chart}
            result={result}
            theme={theme}
            loading={loading && !result}
            error={error}
            height={heightPx}
            onRetry={() => setRetry((n) => n + 1)}
          />
        )}
      </div>
    </article>
  );
}
