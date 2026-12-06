'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AtlasFilters, AtlasMeta, ProjectsPage, HpiSeries, MicromarketFeatureProperties, MicromarketSummary, MicromarketSummaryRow, ProjectRow } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { cn } from '@noesis/ui/lib/cn';
import { describeError, fetchProjects, fetchTrends } from './api';
import { ChartBlock } from './chart-block';
import { trendResult } from './chart-data';
import { downloadText, projectsCsv, trendsCsv } from './csv';
import { asOfText, dateLabel, formatCount, mergeSources, promoterDisplay } from './format';
import { COMPLETION_COPY, METRICS, OSM_HOME_URL, metricOfRow } from './metrics';
import { SourceLine } from './source-line';
import { EmptyState, ErrorState, RowsSkeleton } from './states';
import { useAtlasFetch } from './use-atlas-fetch';

export function hpiLine(hpi: HpiSeries): string | null {
  const last = hpi.points[hpi.points.length - 1];
  if (!last) return null;
  return `City context, ${hpi.city}: RBI housing index ${last.value} (${hpi.basePeriod}) for the quarter ending ${dateLabel(last.quarter)}.`;
}

export function DetailPanel({
  workspaceId,
  region,
  summary,
  filters,
  hpi,
  inCompare,
  compareFull,
  watching,
  watchPending,
  onToggleCompare,
  onToggleWatch,
  onClose,
  className,
}: {
  workspaceId: string;
  region: MicromarketFeatureProperties;
  summary: MicromarketSummary | null;
  filters: AtlasFilters;
  hpi: { data: HpiSeries | null; loading: boolean; error: unknown };
  inCompare: boolean;
  compareFull: boolean;
  watching?: boolean | undefined;
  watchPending?: boolean | undefined;
  onToggleCompare: () => void;
  onToggleWatch?: (() => void) | undefined;
  onClose: () => void;
  className?: string | undefined;
}): ReactNode {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, [region.id]);

  const filterKey = `${filters.from}|${filters.to}|${(filters.statuses ?? []).join(',')}`;
  const trends = useAtlasFetch(`trends:${workspaceId}:${region.id}:${filterKey}`, (s) => fetchTrends(workspaceId, [region.id], filters, s));

  const first = useAtlasFetch(`projects:${workspaceId}:${region.id}:${filterKey}`, (s) =>
    fetchProjects(workspaceId, region.id, filters, undefined, s),
  );
  // Further pages are tied to the first page they extend, so a filter change drops them.
  const [extra, setExtra] = useState<{ base: ProjectsPage; rows: ProjectRow[]; cursor: string | null; meta: AtlasMeta } | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const extraValid = extra !== null && extra.base === first.data;
  const rows: ProjectRow[] = [...(first.data?.rows ?? []), ...(extraValid ? extra.rows : [])];
  const cursor = extraValid ? extra.cursor : (first.data?.cursor ?? null);
  const projMeta = extraValid ? extra.meta : (first.data?.meta ?? null);
  const projLoading = first.loading || moreLoading;
  const projError = first.error ? describeError(first.error) : moreError;

  async function loadMore(): Promise<void> {
    if (!cursor || !first.data) return;
    setMoreLoading(true);
    setMoreError(null);
    try {
      const p = await fetchProjects(workspaceId, region.id, filters, cursor);
      const prev = extraValid ? extra.rows : [];
      setExtra({ base: first.data, rows: [...prev, ...p.rows], cursor: p.cursor, meta: p.meta });
    } catch (e) {
      setMoreError(describeError(e));
    } finally {
      setMoreLoading(false);
    }
  }

  const row: MicromarketSummaryRow | undefined = summary?.rows.find((r) => r.micromarketId === region.id);
  const names = useMemo(() => new Map([[region.id, region.name]]), [region]);
  const sources = mergeSources(summary?.meta, trends.data?.meta);
  const projSourceList = mergeSources(projMeta);
  const ctx = { sources, filters };
  const trendErr = trends.error ? describeError(trends.error) : null;
  const hpiText = hpi.data ? hpiLine(hpi.data) : null;

  return (
    <section aria-labelledby="atlas-detail-title" className={cn('flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-sm', className)} data-testid="detail-panel">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-caption tracking-wide text-muted-foreground uppercase">{region.district}</p>
          <h2 id="atlas-detail-title" ref={headingRef} tabIndex={-1} className="text-h3 text-foreground focus:outline-none">
            {region.name}
          </h2>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </header>

      {hpi.data && hpiText ? (
        <div className="rounded-md bg-muted p-3 text-small">
          <p>{hpiText}</p>
          <SourceLine sources={hpi.data.meta.sources} />
        </div>
      ) : hpi.loading ? null : (
        <p className="text-small text-muted-foreground">City context is not available right now.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onToggleCompare} disabled={!inCompare && compareFull} aria-pressed={inCompare}>
          {inCompare ? 'Remove from compare' : 'Add to compare'}
        </Button>
        {onToggleWatch ? (
          <Button type="button" size="sm" variant={watching ? 'secondary' : 'outline'} disabled={watchPending} onClick={onToggleWatch} aria-pressed={Boolean(watching)}>
            {watching ? 'Watching market' : 'Watch micro-market'}
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!trends.data}
          onClick={() => trends.data && downloadText(`atlas-${region.slug}-monthly.csv`, trendsCsv(ctx, names, trends.data))}
        >
          Export monthly CSV
        </Button>
      </div>

      <section aria-label="Key figures" className="flex flex-col gap-2">
        {row ? (
          <dl className="grid grid-cols-2 gap-2">
            {METRICS.map((m) => (
              <div key={m.key} className="rounded-md border bg-background p-3">
                <dt className="font-mono text-caption tracking-wide text-muted-foreground uppercase">{m.label}</dt>
                <dd className="text-h2 text-foreground tabular-nums">{formatCount(metricOfRow(row, m.key))}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <EmptyState title="No counts for this micro-market with the current filters." />
        )}
        {row ? (
          <p className="text-small text-muted-foreground">
            Flats are tagged on {formatCount(row.unitsKnownProjects)} of {formatCount(row.projectsRegistered)} features mapped in the window.
          </p>
        ) : null}
        <SourceLine sources={sources} boundaries />
      </section>

      <section aria-label="Monthly trends" className="flex flex-col gap-3">
        <h3 className="text-small font-semibold text-foreground">Monthly mapping trends</h3>
        <ChartBlock
          title="Features mapped per month"
          kind="bar"
          multi={false}
          result={trends.data ? trendResult(trends.data, 'projectsRegistered', 'Mapped features', names) : null}
          loading={trends.loading}
          error={trendErr}
          onRetry={trends.reload}
          sources={sources}
          filters={filters}
        />
        <ChartBlock
          title="Tagged flats per month"
          kind="line"
          multi={false}
          result={trends.data ? trendResult(trends.data, 'unitsLaunched', 'Tagged flats', names) : null}
          loading={trends.loading}
          error={trendErr}
          onRetry={trends.reload}
          sources={sources}
          filters={filters}
        />
        <ChartBlock
          title="Dated starts per month"
          kind="bar"
          multi={false}
          result={trends.data ? trendResult(trends.data, 'completionsDue', 'Dated start / built', names) : null}
          loading={trends.loading}
          error={trendErr}
          onRetry={trends.reload}
          sources={sources}
          filters={filters}
        />
        <p className="text-small text-muted-foreground">{COMPLETION_COPY}</p>
      </section>

      <section aria-label="Features" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-small font-semibold text-foreground">Features in OpenStreetMap</h3>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={rows.length === 0}
            onClick={() => downloadText(`atlas-${region.slug}-features.csv`, projectsCsv({ sources: projSourceList, filters }, region.name, rows))}
          >
            Export loaded features CSV
          </Button>
        </div>
        {projError ? <ErrorState message={projError} onRetry={() => (first.error ? first.reload() : void loadMore())} /> : null}
        {rows.length === 0 && projLoading ? <RowsSkeleton label="Loading features" rows={3} rowHeight={36} /> : null}
        {rows.length === 0 && !projLoading && !projError ? <EmptyState title="No features match these filters." /> : null}
        {rows.length > 0 ? <ProjectTable rows={rows} /> : null}
        {cursor ? (
          <Button type="button" size="sm" variant="outline" className="self-start" disabled={projLoading} onClick={() => void loadMore()}>
            {projLoading ? 'Loading' : 'Load more features'}
          </Button>
        ) : null}
        <SourceLine sources={projSourceList.length > 0 ? projSourceList : sources} />
        <p className="text-small text-muted-foreground">
          Features are sourced from{' '}
          <a href={OSM_HOME_URL} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
            OpenStreetMap
          </a>{' '}
          (ODbL 1.0). As of {asOfText(projSourceList.length > 0 ? projSourceList : sources)}.
        </p>
      </section>
    </section>
  );
}

export function ProjectTable({ rows }: { rows: readonly ProjectRow[] }): ReactNode {
  return (
    <div className="overflow-x-auto rounded-md border bg-card" tabIndex={0} role="region" aria-label="Features table, scrollable">
      <table className="w-full min-w-176 text-left text-caption">
        <thead className="border-b text-muted-foreground">
          <tr>
            <th scope="col" className="px-2 py-2 font-medium">Feature</th>
            <th scope="col" className="px-2 py-2 font-medium">OSM ref</th>
            <th scope="col" className="px-2 py-2 font-medium">Operator</th>
            <th scope="col" className="px-2 py-2 font-medium">Category</th>
            <th scope="col" className="px-2 py-2 font-medium">Mapped / updated</th>
            <th scope="col" className="px-2 py-2 font-medium">Start date</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.externalRef} className="border-b last:border-0">
              <th scope="row" className="px-2 py-1.5 font-medium">{r.name}</th>
              <td className="px-2 py-1.5 font-mono">{r.externalRef}</td>
              <td className="px-2 py-1.5">{promoterDisplay(r)}</td>
              <td className="px-2 py-1.5">{r.status ?? 'Not stated'}</td>
              <td className="px-2 py-1.5">{dateLabel(r.registrationDate)}</td>
              <td className="px-2 py-1.5">{dateLabel(r.possessionDate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
