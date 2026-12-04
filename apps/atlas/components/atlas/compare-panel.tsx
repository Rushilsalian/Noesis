'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AtlasFilters, MicromarketFeatureProperties, MicromarketSummary } from '@noesis/shared';
import { describeError, fetchTrends } from './api';
import { ChartBlock } from './chart-block';
import { trendResult } from './chart-data';
import { downloadText, trendsCsv } from './csv';
import { formatCount, mergeSources } from './format';
import { COMPLETION_COPY, METRICS, metricOfRow, TREND_METRICS, type MetricKey, type TrendMetric } from './metrics';
import { SourceLine } from './source-line';
import { EmptyState } from './states';
import { BTN, INPUT } from './ui';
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
}: {
  workspaceId: string;
  regions: readonly MicromarketFeatureProperties[];
  summary: MicromarketSummary | null;
  filters: AtlasFilters;
  metric: MetricKey;
  onRemove: (id: string) => void;
  onClose: () => void;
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
    <section aria-labelledby="atlas-compare-title" className="flex flex-col gap-4 rounded-lg border border-border p-4" data-testid="compare-panel">
      <header className="flex items-start justify-between gap-3">
        <h2 id="atlas-compare-title" ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight focus:outline-none">
          Compare micro-markets
        </h2>
        <button type="button" onClick={onClose} className={BTN}>
          Close
        </button>
      </header>
      {!ready ? (
        <EmptyState title="Choose 2 to 4 micro-markets to compare.">
          Tick the Compare box in the list, or use Add to compare in a micro-market panel.
        </EmptyState>
      ) : (
        <>
          <label className="flex max-w-60 flex-col gap-1 text-xs font-medium">
            Monthly series
            <select value={trendMetric} onChange={(e) => setTrendMetric(e.target.value as TrendMetric)} className={INPUT}>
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
          <div className="overflow-x-auto rounded-md border border-border" tabIndex={0} role="region" aria-label="Comparison table, scrollable">
            <table className="w-full min-w-120 text-left text-sm">
              <caption className="sr-only">Counts for the selected micro-markets</caption>
              <thead className="border-b border-border text-xs text-muted-foreground">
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
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <th scope="row" className="px-3 py-1 font-medium">{r.name}</th>
                      {METRICS.map((m) => (
                        <td key={m.key} className="px-3 py-1 text-right tabular-nums">{row ? formatCount(metricOfRow(row, m.key)) : 'No data'}</td>
                      ))}
                      <td className="px-3 py-1">
                        <button type="button" onClick={() => onRemove(r.id)} className={BTN} aria-label={`Remove ${r.name} from compare`}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <SourceLine sources={sources} boundaries />
          <p className="text-xs text-muted-foreground">{COMPLETION_COPY}</p>
          <div>
            <button
              type="button"
              className={BTN}
              disabled={!trends.data}
              onClick={() => trends.data && downloadText('atlas-compare-monthly.csv', trendsCsv({ sources, filters }, names, trends.data))}
            >
              Export comparison CSV
            </button>
          </div>
        </>
      )}
    </section>
  );
}
