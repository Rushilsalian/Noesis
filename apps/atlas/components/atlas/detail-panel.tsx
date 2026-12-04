'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AtlasFilters, AtlasMeta, ProjectsPage, HpiSeries, MicromarketFeatureProperties, MicromarketSummary, MicromarketSummaryRow, ProjectRow } from '@noesis/shared';
import { describeError, fetchProjects, fetchTrends } from './api';
import { ChartBlock } from './chart-block';
import { trendResult } from './chart-data';
import { downloadText, projectsCsv, trendsCsv } from './csv';
import { asOfText, dateLabel, formatCount, mergeSources, promoterDisplay } from './format';
import { COMPLETION_COPY, MAHARERA_HOME_URL, METRICS, metricOfRow } from './metrics';
import { SourceLine } from './source-line';
import { EmptyState, ErrorState, LoadingState } from './states';
import { BTN } from './ui';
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
  onToggleCompare,
  onClose,
}: {
  workspaceId: string;
  region: MicromarketFeatureProperties;
  summary: MicromarketSummary | null;
  filters: AtlasFilters;
  hpi: { data: HpiSeries | null; loading: boolean; error: unknown };
  inCompare: boolean;
  compareFull: boolean;
  onToggleCompare: () => void;
  onClose: () => void;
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
    <section aria-labelledby="atlas-detail-title" className="flex flex-col gap-4 rounded-lg border border-border p-4" data-testid="detail-panel">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 id="atlas-detail-title" ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight focus:outline-none">
            {region.name}
          </h2>
          <p className="text-sm text-muted-foreground">{region.district}</p>
        </div>
        <button type="button" onClick={onClose} className={BTN}>
          Close
        </button>
      </header>

      {hpi.data && hpiText ? (
        <div className="rounded-md bg-primary/10 p-2 text-xs">
          <p>{hpiText}</p>
          <SourceLine sources={hpi.data.meta.sources} />
        </div>
      ) : hpi.loading ? null : (
        <p className="text-xs text-muted-foreground">City context is not available right now.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onToggleCompare} disabled={!inCompare && compareFull} className={BTN} aria-pressed={inCompare}>
          {inCompare ? 'Remove from compare' : 'Add to compare'}
        </button>
        <button
          type="button"
          className={BTN}
          disabled={!trends.data}
          onClick={() => trends.data && downloadText(`atlas-${region.slug}-monthly.csv`, trendsCsv(ctx, names, trends.data))}
        >
          Export monthly CSV
        </button>
      </div>

      <section aria-label="Key figures">
        {row ? (
          <dl className="grid grid-cols-2 gap-2">
            {METRICS.map((m) => (
              <div key={m.key} className="rounded-md border border-border p-2">
                <dt className="text-xs text-muted-foreground">{m.label}</dt>
                <dd className="text-xl font-semibold tabular-nums">{formatCount(metricOfRow(row, m.key))}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <EmptyState title="No counts for this micro-market with the current filters." />
        )}
        {row ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Units are stated by {formatCount(row.unitsKnownProjects)} of {formatCount(row.projectsRegistered)} registered projects.
          </p>
        ) : null}
        <SourceLine sources={sources} boundaries />
      </section>

      <section aria-label="Monthly trends" className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold">Monthly trends</h3>
        <ChartBlock
          title="Projects registered per month"
          kind="bar"
          multi={false}
          result={trends.data ? trendResult(trends.data, 'projectsRegistered', 'Projects registered', names) : null}
          loading={trends.loading}
          error={trendErr}
          onRetry={trends.reload}
          sources={sources}
          filters={filters}
        />
        <ChartBlock
          title="Units launched per month"
          kind="line"
          multi={false}
          result={trends.data ? trendResult(trends.data, 'unitsLaunched', 'Units launched', names) : null}
          loading={trends.loading}
          error={trendErr}
          onRetry={trends.reload}
          sources={sources}
          filters={filters}
        />
        <ChartBlock
          title="Completions due per month"
          kind="bar"
          multi={false}
          result={trends.data ? trendResult(trends.data, 'completionsDue', 'Completions due', names) : null}
          loading={trends.loading}
          error={trendErr}
          onRetry={trends.reload}
          sources={sources}
          filters={filters}
        />
        <p className="text-xs text-muted-foreground">{COMPLETION_COPY}</p>
      </section>

      <section aria-label="Projects" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Projects as published</h3>
          <button
            type="button"
            className={BTN}
            disabled={rows.length === 0}
            onClick={() => downloadText(`atlas-${region.slug}-projects.csv`, projectsCsv({ sources: projSourceList, filters }, region.name, rows))}
          >
            Export loaded projects CSV
          </button>
        </div>
        {projError ? <ErrorState message={projError} onRetry={() => (first.error ? first.reload() : void loadMore())} /> : null}
        {rows.length === 0 && projLoading ? <LoadingState label="Loading projects" /> : null}
        {rows.length === 0 && !projLoading && !projError ? <EmptyState title="No projects match these filters." /> : null}
        {rows.length > 0 ? <ProjectTable rows={rows} /> : null}
        {cursor ? (
          <button type="button" className={BTN} disabled={projLoading} onClick={() => void loadMore()}>
            {projLoading ? 'Loading' : 'Load more projects'}
          </button>
        ) : null}
        <SourceLine sources={projSourceList.length > 0 ? projSourceList : sources} />
        <p className="text-xs text-muted-foreground">
          Registration details are as published by MahaRERA. Look up a registration number on the{' '}
          <a href={MAHARERA_HOME_URL} target="_blank" rel="noopener noreferrer" className="underline">
            MahaRERA website
          </a>
          . As of {asOfText(projSourceList.length > 0 ? projSourceList : sources)}.
        </p>
      </section>
    </section>
  );
}

export function ProjectTable({ rows }: { rows: readonly ProjectRow[] }): ReactNode {
  return (
    <div className="overflow-x-auto rounded-md border border-border" tabIndex={0} role="region" aria-label="Projects table, scrollable">
      <table className="w-full min-w-176 text-left text-xs">
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className="px-2 py-2 font-medium">Project</th>
            <th scope="col" className="px-2 py-2 font-medium">Registration no.</th>
            <th scope="col" className="px-2 py-2 font-medium">Promoter</th>
            <th scope="col" className="px-2 py-2 font-medium">Status</th>
            <th scope="col" className="px-2 py-2 font-medium">Registered</th>
            <th scope="col" className="px-2 py-2 font-medium">Proposed completion date (as currently registered)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.externalRef} className="border-b border-border last:border-0">
              <th scope="row" className="px-2 py-1.5 font-medium">{r.name}</th>
              <td className="px-2 py-1.5">{r.externalRef}</td>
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
