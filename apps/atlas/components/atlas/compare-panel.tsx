'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AtlasFilters, MicromarketFeatureProperties, MicromarketSummary } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { cn } from '@noesis/ui/lib/cn';
import { describeError, fetchTrends } from './api';
import { ChartBlock } from './chart-block';
import { trendResult } from './chart-data';
import { downloadText, trendsCsv } from './csv';
import { formatCount, mergeSources } from './format';
import { COMPLETION_COPY, METRICS, metricOfRow, TREND_METRICS, type MetricKey, type TrendMetric } from './metrics';
import { SourceLine } from './source-line';
import { EmptyState } from './states';
import { FIELD } from './controls';
import { useAtlasFetch } from './use-atlas-fetch';

export function toTrendMetric(m: MetricKey): TrendMetric {
  return m === 'activeProjects' ? 'projectsRegistered' : m;
}

export function ComparePanel({
  workspaceId,
  regions,
  summary,
  filters,
  metric,
  onRemove,
  onClose,
  className,
}: {
  workspaceId: string;
  regions: readonly MicromarketFeatureProperties[];
  summary: MicromarketSummary | null;
  filters: AtlasFilters;
  metric: MetricKey;
  onRemove: (id: string) => void;
  onClose: () => void;
  className?: string | undefined;
}): ReactNode {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const [override, setTrendMetric] = useState<TrendMetric | null>(null);
  const trendMetric = override ?? toTrendMetric(metric);

  const ready = regions.length >= 2;
  const ids = regions.map((r) => r.id);
  const filterKey = `${filters.from}|${filters.to}|${(filters.statuses ?? []).join(',')}`;
  const trends = useAtlasFetch(ready ? `cmp:${workspaceId}:${ids.join(',')}:${filterKey}` : null, (s) =>
    fetchTrends(workspaceId, ids, filters, s),
  );
  const names = useMemo(() => new Map(regions.map((r) => [r.id, r.name])), [regions]);
  const sources = mergeSources(summary?.meta, trends.data?.meta);
  const label = METRICS.find((m) => m.key === trendMetric)?.label ?? 'Count';

  return (
    <section aria-labelledby="atlas-compare-title" className={cn('flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-sm', className)} data-testid="compare-panel">
      <header className="flex items-start justify-between gap-3">
        <h2 id="atlas-compare-title" ref={headingRef} tabIndex={-1} className="text-h3 text-foreground focus:outline-none">
          Compare micro-markets
        </h2>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </header>
      {!ready ? (
        <EmptyState title="Choose 2 to 4 micro-markets to compare.">
          Tick the Compare box in the list, or use Add to compare in a micro-market panel.
        </EmptyState>
      ) : (
        <>
          <label className="flex max-w-60 flex-col gap-1 text-caption font-medium text-muted-foreground">
            Monthly series
            <select value={trendMetric} onChange={(e) => setTrendMetric(e.target.value as TrendMetric)} className={FIELD}>
              {TREND_METRICS.map((k) => (
                <option key={k} value={k}>
                  {METRICS.find((m) => m.key === k)?.label}
                </option>
              ))}
            </select>
          </label>
          <ChartBlock
            title={`${label} per month`}
            kind="line"
            multi
            result={trends.data ? trendResult(trends.data, trendMetric, label, names) : null}
            loading={trends.loading}
            error={trends.error ? describeError(trends.error) : null}
            onRetry={trends.reload}
            sources={sources}
            filters={filters}
          />
          <div className="overflow-x-auto rounded-md border bg-card" tabIndex={0} role="region" aria-label="Comparison table, scrollable">
            <table className="w-full min-w-120 text-left text-small">
              <caption className="sr-only">Counts for the selected micro-markets</caption>
              <thead className="border-b text-caption text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Micro-market</th>
                  {METRICS.map((m) => (
                    <th key={m.key} scope="col" className="px-3 py-2 text-right font-medium">{m.label}</th>
                  ))}
                  <th scope="col" className="px-3 py-2"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {regions.map((r) => {
                  const row = summary?.rows.find((x) => x.micromarketId === r.id);
                  return (
                    <tr key={r.id} className="border-b last:border-0">
                      <th scope="row" className="px-3 py-1 font-medium">{r.name}</th>
                      {METRICS.map((m) => (
                        <td key={m.key} className="px-3 py-1 text-right tabular-nums">{row ? formatCount(metricOfRow(row, m.key)) : 'No data'}</td>
                      ))}
                      <td className="px-3 py-1">
                        <Button type="button" size="sm" variant="outline" onClick={() => onRemove(r.id)} aria-label={`Remove ${r.name} from compare`}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <SourceLine sources={sources} boundaries />
          <p className="text-small text-muted-foreground">{COMPLETION_COPY}</p>
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!trends.data}
              onClick={() => trends.data && downloadText('atlas-compare-monthly.csv', trendsCsv({ sources, filters }, names, trends.data))}
            >
              Export comparison CSV
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
