'use client';

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ATLAS_MAX_COMPARE, type HpiSeries, type MicromarketFeatureProperties, type MicromarketShapes, type MicromarketSummary } from '@noesis/shared';
import { preloadChartCanvas } from '@noesis/charts';
import { AtlasApiError, describeError, fetchHpi, fetchShapes, fetchSummary } from './api';
import { buildClassing } from './classing';
import { ComparePanel } from './compare-panel';
import { downloadText, summaryCsv } from './csv';
import { DetailPanel } from './detail-panel';
import { downloadBlob } from './export-image';
import { filterKey, rangeError, toAtlasFilters, type RawFilters } from './filters';
import { FiltersBar } from './filters-bar';
import { footerLines, mergeSources, unmatchedNote } from './format';
import { Legend } from './legend';
import type { MapHandle } from './map-view';
import { BOUNDARY_ATTRIBUTION, DEFAULT_METRIC, metricDef, metricOfRow, type MetricKey } from './metrics';
import { RegionList } from './region-list';
import { SourceLine } from './source-line';
import { EmptyState, ErrorState, LoadingState, NotEnabledState } from './states';
import { BTN } from './ui';
import { useAtlasFetch } from './use-atlas-fetch';

const loadMapView = () => import('./map-view').then((m) => ({ default: m.MapView }));
const MapView = lazy(loadMapView);
// Start the MapLibre chunk as soon as this module evaluates in the browser, before mount and before any data.
if (typeof window !== 'undefined') void loadMapView().catch(() => undefined);

/** Server-rendered first payload; a null part is fetched by the client as before. */
export interface AtlasInitial {
  shapes: MicromarketShapes | null;
  summary: MicromarketSummary | null;
  hpi: HpiSeries | null;
}

const noopSubscribe = (): (() => void) => () => undefined;

type Panel = { kind: 'detail'; id: string } | { kind: 'compare' } | null;

export function AtlasApp({
  workspaceId,
  workspaceName,
  initialRange,
  initial,
}: {
  workspaceId: string;
  workspaceName: string;
  initialRange: { from: string; to: string };
  /** Data for `initialRange` with no status filter, fetched on the server after the access check. */
  initial?: AtlasInitial | null;
}): ReactNode {
  // False during server render and hydration, so maplibre-gl is never imported on the server.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [metric, setMetric] = useState<MetricKey>(DEFAULT_METRIC);
  const [raw, setRaw] = useState<RawFilters>({ ...initialRange, statuses: [] });
  const [applied, setApplied] = useState<RawFilters>(raw);
  const [panel, setPanel] = useState<Panel>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [mapHandle, setMapHandle] = useState<MapHandle | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const restoreFocus = useRef<HTMLElement | null>(null);

  // Start the MapLibre chunk and the ECharts chunk together with the data requests.
  useEffect(() => {
    void loadMapView().catch(() => undefined);
    preloadChartCanvas();
  }, []);

  // Debounce filter changes so typing in the month inputs does not fire a request per keystroke.
  useEffect(() => {
    if (rangeError(raw) !== null) return undefined;
    const t = setTimeout(() => setApplied(raw), 300);
    return () => clearTimeout(t);
  }, [raw]);

  const rangeMsg = rangeError(raw);
  const filters = useMemo(() => toAtlasFilters(applied), [applied]);

  const shapes = useAtlasFetch(`shapes:${workspaceId}`, (s) => fetchShapes(workspaceId, s), initial?.shapes);
  const summary = useAtlasFetch(`summary:${workspaceId}:${filterKey(filters)}`, (s) => fetchSummary(workspaceId, filters, s), initial?.summary);
  const hpi = useAtlasFetch(`hpi:${workspaceId}`, (s) => fetchHpi(workspaceId, s), initial?.hpi);

  const regions: MicromarketFeatureProperties[] = useMemo(() => shapes.data?.features.map((f) => f.properties) ?? [], [shapes.data]);
  const regionById = useMemo(() => new Map(regions.map((r) => [r.id, r])), [regions]);
  const classing = useMemo(
    () => buildClassing((summary.data?.rows ?? []).map((r) => metricOfRow(r, metric))),
    [summary.data, metric],
  );
  const sources = mergeSources(shapes.data?.meta, summary.data?.meta);

  const notEnabled =
    (shapes.error instanceof AtlasApiError && shapes.error.notEnabled) ||
    (summary.error instanceof AtlasApiError && summary.error.notEnabled);

  const openDetail = useCallback((id: string, trigger?: HTMLElement) => {
    restoreFocus.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setPanel({ kind: 'detail', id });
  }, []);
  const closePanel = useCallback(() => {
    setPanel(null);
    const el = restoreFocus.current;
    restoreFocus.current = null;
    if (el && document.contains(el)) el.focus();
  }, []);
  const toggleCompare = useCallback((id: string) => {
    setCompareIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= ATLAS_MAX_COMPARE ? ids : [...ids, id]));
  }, []);

  useEffect(() => {
    if (!panel) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLElement && e.target.closest('details[open]'))) closePanel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [panel, closePanel]);

  if (notEnabled) return <NotEnabledState />;

  const selectedId = panel?.kind === 'detail' ? panel.id : null;
  const selectedRegion = selectedId ? regionById.get(selectedId) : undefined;
  const compareRegions = compareIds.flatMap((id) => {
    const r = regionById.get(id);
    return r ? [r] : [];
  });
  const metricInfo = metricDef(metric);

  async function exportMapPng(): Promise<void> {
    if (!mapHandle) return;
    setExporting(true);
    setExportError(null);
    try {
      const blob = await mapHandle.exportPng(
        footerLines(`Noesis Atlas: ${metricInfo.label} per micro-market`, sources, filters, [BOUNDARY_ATTRIBUTION, 'Basemap: OpenFreeMap, data from OpenStreetMap contributors']),
      );
      downloadBlob('atlas-map.png', blob);
    } catch {
      setExportError('The map image could not be created. Try again.');
    } finally {
      setExporting(false);
    }
  }

  function exportSummaryCsv(): void {
    if (!summary.data) return;
    downloadText('atlas-micromarkets-summary.csv', summaryCsv({ sources, filters }, regionById, summary.data.rows));
  }

  const panelOpen = panel !== null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">{workspaceName}</h2>
        <p className="text-xs text-muted-foreground">{metricInfo.help}</p>
      </div>

      <FiltersBar metric={metric} filters={raw} rangeError={rangeMsg} onMetric={setMetric} onFilters={setRaw} />

      <div className={panelOpen ? 'grid gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]' : 'grid gap-4'}>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="relative h-[55vh] min-h-80 overflow-hidden rounded-lg border border-border xl:h-[calc(100vh-17rem)]">
            {mounted ? (
              <Suspense fallback={<LoadingState label="Loading map" />}>
                <MapView
                  shapes={shapes.data}
                  summary={summary.data}
                  metric={metric}
                  classing={classing}
                  selectedId={selectedId}
                  compareIds={compareIds}
                  onSelect={(id) => openDetail(id)}
                  onHandle={setMapHandle}
                />
              </Suspense>
            ) : (
              <LoadingState label="Loading map" />
            )}
            {shapes.loading ? (
              <div className="absolute left-3 top-3 z-10 rounded-md bg-background/90 shadow">
                <LoadingState label="Loading micro-market boundaries" />
              </div>
            ) : null}
          </div>

          {shapes.error ? <ErrorState message={describeError(shapes.error)} onRetry={shapes.reload} /> : null}
          {!shapes.loading && !shapes.error && regions.length === 0 ? (
            <EmptyState title="No micro-markets have been loaded yet.">Boundaries are added by the Noesis team.</EmptyState>
          ) : null}
          {summary.error && !shapes.error ? <ErrorState message={describeError(summary.error)} onRetry={summary.reload} /> : null}
          {summary.loading && !shapes.loading ? <LoadingState label="Updating counts" /> : null}

          <Legend metric={metric} classing={classing} />

          {summary.data && unmatchedNote(summary.data.unmatched) ? (
            <p className="text-xs text-muted-foreground" data-testid="unmatched-note">
              {unmatchedNote(summary.data.unmatched)}.
            </p>
          ) : null}
          {sources.length > 0 ? <SourceLine sources={sources} boundaries /> : null}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={BTN} onClick={() => void exportMapPng()} disabled={!mapHandle || exporting || !shapes.data}>
              {exporting ? 'Preparing image' : 'Download map PNG'}
            </button>
            <button type="button" className={BTN} onClick={exportSummaryCsv} disabled={!summary.data}>
              Export counts CSV
            </button>
            <button
              type="button"
              className={BTN}
              disabled={compareIds.length < 2}
              onClick={(e) => {
                restoreFocus.current = e.currentTarget;
                setPanel({ kind: 'compare' });
              }}
              aria-describedby="atlas-compare-hint"
            >
              Compare ({compareIds.length})
            </button>
            <span id="atlas-compare-hint" className="self-center text-xs text-muted-foreground">
              Tick 2 to {ATLAS_MAX_COMPARE} micro-markets in the list to compare.
            </span>
          </div>
          {exportError ? <ErrorState message={exportError} /> : null}

          {regions.length > 0 ? (
            <RegionList
              regions={regions}
              summary={summary.data}
              metric={metric}
              selectedId={selectedId}
              compareIds={compareIds}
              onOpen={(id, trigger) => openDetail(id, trigger)}
              onToggleCompare={toggleCompare}
            />
          ) : null}
        </div>

        {panel?.kind === 'detail' && selectedRegion ? (
          <aside aria-label="Micro-market detail" className="min-w-0">
            <DetailPanel
              key={selectedRegion.id}
              workspaceId={workspaceId}
              region={selectedRegion}
              summary={summary.data}
              filters={filters}
              hpi={hpi}
              inCompare={compareIds.includes(selectedRegion.id)}
              compareFull={compareIds.length >= ATLAS_MAX_COMPARE}
              onToggleCompare={() => toggleCompare(selectedRegion.id)}
              onClose={closePanel}
            />
          </aside>
        ) : null}
        {panel?.kind === 'compare' ? (
          <aside aria-label="Compare micro-markets" className="min-w-0">
            <ComparePanel
              workspaceId={workspaceId}
              regions={compareRegions}
              summary={summary.data}
              filters={filters}
              metric={metric}
              onRemove={toggleCompare}
              onClose={closePanel}
            />
          </aside>
        ) : null}
      </div>
    </div>
  );
}
