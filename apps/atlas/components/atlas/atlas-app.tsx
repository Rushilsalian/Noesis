'use client';

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Bell, Download, FileSpreadsheet, GitCompareArrows } from 'lucide-react';
import { ATLAS_CITY_META, ATLAS_MAX_COMPARE, type AtlasCity, type HpiSeries, type MicromarketFeatureProperties, type MicromarketShapes, type MicromarketSummary } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@noesis/ui/components/sheet';
import { cn } from '@noesis/ui/lib/cn';
import { AtlasApiError, createWatch, deleteWatch, describeError, fetchAlerts, fetchHpi, fetchShapes, fetchSummary, fetchWatches, markAlertsRead } from './api';
import { AlertsPanel } from './alerts-panel';
import { buildClassing } from './classing';
import { ComparePanel } from './compare-panel';
import { downloadText, summaryCsv } from './csv';
import { DetailPanel } from './detail-panel';
import { downloadBlob } from './export-image';
import { filterKey, rangeError, toAtlasFilters, type RawFilters } from './filters';
import { FiltersBar } from './filters-bar';
import { footerLines, mergeSources, monthLabel, unmatchedNote } from './format';
import { Legend } from './legend';
import type { MapHandle } from './map-view';
import { BOUNDARY_ATTRIBUTION, DEFAULT_METRIC, metricDef, metricOfRow, type MetricKey } from './metrics';
import { RegionList } from './region-list';
import { SourceLine } from './source-line';
import { EmptyState, ErrorState, LoadingState, MapPlaceholder, NotEnabledState } from './states';
import { useAtlasFetch } from './use-atlas-fetch';

const loadMapView = () => import('./map-view').then((m) => ({ default: m.MapView }));
const MapView = lazy(loadMapView);

/** Server-rendered first payload; a null part is fetched by the client as before. */
export interface AtlasInitial {
  shapes: MicromarketShapes | null;
  summary: MicromarketSummary | null;
  hpi: HpiSeries | null;
}

const noopSubscribe = (): (() => void) => () => undefined;

const DESKTOP_QUERY = '(min-width: 1024px)';
const subscribeDesktop = (notify: () => void): (() => void) => {
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener('change', notify);
  return () => mq.removeEventListener('change', notify);
};
const isDesktopNow = (): boolean => window.matchMedia(DESKTOP_QUERY).matches;

type Panel = { kind: 'detail'; id: string } | { kind: 'compare' } | { kind: 'alerts' } | null;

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
  // Detail and compare are a side panel on desktop and a sheet below 1024 px.
  const isDesktop = useSyncExternalStore(subscribeDesktop, isDesktopNow, () => true);
  // MapLibre starts after the first paint so the shell (and the LCP text) is not held up by its chunk.
  const [mapStarted, setMapStarted] = useState(false);
  const [city, setCity] = useState<AtlasCity>('MMR');
  const [metric, setMetric] = useState<MetricKey>(DEFAULT_METRIC);
  const [raw, setRaw] = useState<RawFilters>({ ...initialRange, statuses: [] });
  const [applied, setApplied] = useState<RawFilters>(raw);
  const [panel, setPanel] = useState<Panel>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [watchPending, setWatchPending] = useState(false);
  const [mapHandle, setMapHandle] = useState<MapHandle | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const restoreFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let timer = 0;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        void loadMapView().catch(() => undefined);
        setMapStarted(true);
      }, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);

  // Debounce filter changes so typing in the month inputs does not fire a request per keystroke.
  useEffect(() => {
    if (rangeError(raw) !== null) return undefined;
    const t = setTimeout(() => setApplied(raw), 300);
    return () => clearTimeout(t);
  }, [raw]);

  const rangeMsg = rangeError(raw);
  const filters = useMemo(() => toAtlasFilters(applied), [applied]);

  const shapes = useAtlasFetch(
    `shapes:${workspaceId}:${city}`,
    (s) => fetchShapes(workspaceId, city, s),
    city === 'MMR' ? initial?.shapes : undefined,
  );
  const summary = useAtlasFetch(
    `summary:${workspaceId}:${city}:${filterKey(filters)}`,
    (s) => fetchSummary(workspaceId, filters, city, s),
    city === 'MMR' ? initial?.summary : undefined,
  );
  const hpi = useAtlasFetch(
    `hpi:${workspaceId}:${city}`,
    (s) => fetchHpi(workspaceId, city, s),
    city === 'MMR' ? initial?.hpi : undefined,
  );
  const watches = useAtlasFetch(`watches:${workspaceId}`, (s) => fetchWatches(workspaceId, s));
  const alerts = useAtlasFetch(`alerts:${workspaceId}`, (s) => fetchAlerts(workspaceId, s));

  const changeCity = useCallback((nextCity: AtlasCity) => {
    setCity(nextCity);
    setPanel(null);
    setCompareIds([]);
  }, []);

  const regions: MicromarketFeatureProperties[] = useMemo(() => shapes.data?.features.map((f) => f.properties) ?? [], [shapes.data]);
  const regionById = useMemo(() => new Map(regions.map((r) => [r.id, r])), [regions]);
  const watchByMarket = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of watches.data?.watches ?? []) {
      map.set(w.micromarketId, w.id);
    }
    return map;
  }, [watches.data]);
  const regionNameMap = useMemo(
    () => new Map(regions.map((r) => [r.id, r.name])),
    [regions],
  );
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
      // Escape inside an open popover or sheet is handled by that component.
      if (e.key === 'Escape' && !(e.target instanceof HTMLElement && e.target.closest('[role="dialog"]'))) closePanel();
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
        footerLines(`Atlas by Noesis (${ATLAS_CITY_META[city].label}): ${metricInfo.label} per micro-market`, sources, filters, [BOUNDARY_ATTRIBUTION, 'Basemap: OpenFreeMap, data from OpenStreetMap contributors']),
      );
      downloadBlob(`atlas-${city.toLowerCase()}-map.png`, blob);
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
  const sidePanel = panelOpen && isDesktop;
  const allZero = summary.data !== null && summary.data.rows.every((r) => r.projectsTotal === 0);
  const statusText = filters.statuses && filters.statuses.length > 0 ? ` with status ${filters.statuses.join(', ')}` : '';

  async function toggleWatch(micromarketId: string): Promise<void> {
    setWatchPending(true);
    try {
      const existingId = watchByMarket.get(micromarketId);
      if (existingId) {
        await deleteWatch(workspaceId, existingId);
      } else {
        await createWatch({ workspaceId, micromarketId, city });
      }
      watches.reload();
    } finally {
      setWatchPending(false);
    }
  }

  async function removeWatch(watchId: string): Promise<void> {
    setWatchPending(true);
    try {
      await deleteWatch(workspaceId, watchId);
      watches.reload();
    } finally {
      setWatchPending(false);
    }
  }

  async function markRead(alertId?: string): Promise<void> {
    await markAlertsRead(workspaceId, alertId);
    alerts.reload();
  }

  const panelContent: ReactNode =
    panel?.kind === 'detail' && selectedRegion ? (
      <DetailPanel
        key={selectedRegion.id}
        workspaceId={workspaceId}
        region={selectedRegion}
        summary={summary.data}
        filters={filters}
        hpi={hpi}
        inCompare={compareIds.includes(selectedRegion.id)}
        compareFull={compareIds.length >= ATLAS_MAX_COMPARE}
        watching={watchByMarket.has(selectedRegion.id)}
        watchPending={watchPending}
        onToggleCompare={() => toggleCompare(selectedRegion.id)}
        onToggleWatch={() => void toggleWatch(selectedRegion.id)}
        onClose={closePanel}
        className={isDesktop ? undefined : 'border-0 bg-transparent p-1 shadow-none'}
      />
    ) : panel?.kind === 'compare' ? (
      <ComparePanel
        workspaceId={workspaceId}
        regions={compareRegions}
        summary={summary.data}
        filters={filters}
        metric={metric}
        onRemove={toggleCompare}
        onClose={closePanel}
        className={isDesktop ? undefined : 'border-0 bg-transparent p-1 shadow-none'}
      />
    ) : panel?.kind === 'alerts' ? (
      <AlertsPanel
        watches={watches.data?.watches ?? []}
        alerts={alerts.data?.alerts ?? []}
        unreadCount={alerts.data?.unreadCount ?? 0}
        loading={alerts.loading}
        error={alerts.error ? describeError(alerts.error) : null}
        regionNames={regionNameMap}
        onSelectRegion={(id) => openDetail(id)}
        onRemoveWatch={(id) => void removeWatch(id)}
        onMarkRead={(id) => void markRead(id)}
        onClose={closePanel}
        className={isDesktop ? undefined : 'border-0 bg-transparent p-1 shadow-none'}
      />
    ) : null;
  const panelLabel =
    panel?.kind === 'compare'
      ? 'Compare micro-markets'
      : panel?.kind === 'alerts'
        ? 'Watched micro-markets and alerts'
        : 'Micro-market detail';

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-h3 text-foreground">{workspaceName}</h2>
        <p className="text-small text-muted-foreground">{metricInfo.help}</p>
      </div>

      <FiltersBar
        city={city}
        metric={metric}
        filters={raw}
        rangeError={rangeMsg}
        onCity={changeCity}
        onMetric={setMetric}
        onFilters={setRaw}
      />

      <div className="grid grid-cols-1 gap-3 lg:h-[calc(100dvh-17.5rem)] lg:min-h-[34rem] lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-h-0 min-w-0 flex-col gap-2">
          <div className="relative h-[55dvh] min-h-80 overflow-hidden rounded-lg border bg-card shadow-sm lg:h-auto lg:min-h-0 lg:flex-1">
            {mounted && mapStarted ? (
              <Suspense fallback={<MapPlaceholder label="Loading map" />}>
                <MapView
                  cityLabel={ATLAS_CITY_META[city].label}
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
              <MapPlaceholder label="Loading map" />
            )}
            {shapes.loading ? (
              <div className="absolute left-3 top-3 z-10 rounded-md border bg-card shadow-md">
                <LoadingState label="Loading micro-market boundaries" />
              </div>
            ) : null}
          </div>

          {shapes.error ? <ErrorState message={describeError(shapes.error)} onRetry={shapes.reload} /> : null}
          {summary.error && !shapes.error ? <ErrorState message={describeError(summary.error)} onRetry={summary.reload} /> : null}
          {summary.loading && !shapes.loading ? <LoadingState label="Updating counts" /> : null}
          {exportError ? <ErrorState message={exportError} /> : null}
        </div>

        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          {sidePanel && panelContent ? (
            <aside aria-label={panelLabel} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
              {panelContent}
            </aside>
          ) : null}

          <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col gap-3', sidePanel && 'hidden')}>
            <Legend metric={metric} classing={classing} />

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => void exportMapPng()} disabled={!mapHandle || exporting || !shapes.data}>
                <Download aria-hidden="true" />
                {exporting ? 'Preparing image' : 'Download map PNG'}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={exportSummaryCsv} disabled={!summary.data}>
                <FileSpreadsheet aria-hidden="true" />
                Export counts CSV
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={compareIds.length < 2}
                onClick={(e) => {
                  restoreFocus.current = e.currentTarget;
                  setPanel({ kind: 'compare' });
                }}
                aria-describedby="atlas-compare-hint"
              >
                <GitCompareArrows aria-hidden="true" />
                Compare ({compareIds.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={(e) => {
                  restoreFocus.current = e.currentTarget;
                  setPanel({ kind: 'alerts' });
                }}
              >
                <Bell aria-hidden="true" />
                Alerts{(alerts.data?.unreadCount ?? 0) > 0 ? ` (${alerts.data?.unreadCount})` : ''}
              </Button>
              <span id="atlas-compare-hint" className="basis-full text-caption text-muted-foreground">
                Tick 2 to {ATLAS_MAX_COMPARE} micro-markets in the list to compare.
              </span>
            </div>

            {!shapes.loading && !shapes.error && regions.length === 0 ? (
              <EmptyState title="No micro-markets have been loaded yet.">Boundaries are added by the Noesis team.</EmptyState>
            ) : null}
            {allZero && regions.length > 0 ? (
              <EmptyState title="No features for these filters.">
                Every micro-market shows 0 for {monthLabel(filters.from)} to {monthLabel(filters.to)}
                {statusText}. Widen the month range{statusText ? ' or clear the category filter' : ''} to check again.
              </EmptyState>
            ) : null}

            {regions.length > 0 ? (
              <RegionList
                regions={regions}
                summary={summary.data}
                metric={metric}
                selectedId={selectedId}
                compareIds={compareIds}
                onOpen={(id, trigger) => openDetail(id, trigger)}
                onToggleCompare={toggleCompare}
                className="max-h-96 lg:max-h-none lg:flex-1"
              />
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        {summary.data && unmatchedNote(summary.data.unmatched) ? (
          <p className="text-caption text-muted-foreground" data-testid="unmatched-note">
            {unmatchedNote(summary.data.unmatched)}.
          </p>
        ) : null}
        {sources.length > 0 ? <SourceLine sources={sources} boundaries /> : null}
      </div>

      {!isDesktop ? (
        <Sheet
          open={panelOpen}
          onOpenChange={(open) => {
            if (!open) closePanel();
          }}
        >
          <SheetContent
            side="right"
            showCloseButton={false}
            className="w-full gap-0 overflow-y-auto p-3 sm:max-w-xl"
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}
          >
            <SheetHeader className="sr-only">
              <SheetTitle>{panelLabel}</SheetTitle>
              <SheetDescription>Counts, trends and features for the selection.</SheetDescription>
            </SheetHeader>
            {panelContent}
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}
