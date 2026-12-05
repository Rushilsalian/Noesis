'use client';

import 'react-grid-layout/css/styles.css';
import './dashboard-grid.css';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { preloadChartCanvas } from '@noesis/charts';
import ReactGridLayout, { useContainerWidth, verticalCompactor, type Layout } from 'react-grid-layout';
import type {
  ChartSpec,
  CreateChartRequest,
  Dashboard,
  DashboardFilter,
  Dataset,
  PreviewTenant,
  UpdateLayoutRequest,
} from '@noesis/shared';
import { describeError, type ApiResult, type ClientError } from './api';
import { ChartCard } from './chart-card';
import { ChartEditor } from './chart-editor';
import { FilterBar, FilterEditor, type RawFilterValues } from './dashboard-filters';
import {
  GRID_COLS,
  GRID_MARGIN,
  ROW_HEIGHT,
  applyLayout,
  chartHeightPx,
  chartsToLayout,
  cleanFilterValues,
  dashboardDatasets,
  layoutChanges,
  needsCanvas,
  publishChecklist,
  withVersion,
} from './dashboard-logic';
import { CalendarClock, Eye, LayoutDashboard, Plus, SlidersHorizontal } from 'lucide-react';
import { ReportSchedulesPanel } from './report-schedules-panel';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button, buttonVariants } from '@noesis/ui/components/button';
import { EmptyState as UiEmptyState } from '@noesis/ui/layout/states';
import { Badge, Crumbs, PageHeader } from './console-ui';
import { dashboardsApi, datasetsApi } from './resources';
import { TenantPicker } from './tenant-picker';
import { parseStoredTenant, serializeTenant, tenantStorageKey } from './tenant-logic';
import { LoadingState, ResourceView, useResource } from './use-resource';
import { inputClass } from '../ui';

export interface BuilderData {
  dashboard: Dashboard;
  datasets: Dataset[];
}

async function loadBuilder(dashboardId: string, workspaceId: string): Promise<ApiResult<BuilderData>> {
  const [d, ds] = await Promise.all([dashboardsApi.get(dashboardId), datasetsApi.list(workspaceId)]);
  if (!d.ok) return d;
  // Same check as the server path (builder-data.ts): a dashboard of another workspace is not found.
  if (d.data.workspaceId !== workspaceId) {
    return { ok: false, error: { status: 404, code: 'not_found', message: 'That dashboard does not exist in this workspace.' } };
  }
  if (!ds.ok) return ds;
  return { ok: true, status: 200, data: { dashboard: d.data, datasets: ds.data } };
}

function noopSubscribe(): () => void {
  return () => undefined;
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or quota: the preference is optional.
  }
}

/** Narrow screens get a stacked, read-only-layout list instead of the 12-column grid. */
const STACK_BELOW_PX = 640;

/** Layout writes are debounced so a burst of drags becomes one request. */
const LAYOUT_DEBOUNCE_MS = 400;

export function DashboardBuilder({
  slug,
  workspaceId,
  dashboardId,
  editable,
  initial,
}: {
  slug: string;
  workspaceId: string;
  dashboardId: string;
  /** False renders the read-only viewer (no edit controls, no drag). */
  editable: boolean;
  /** Dashboard and datasets the server page already loaded; skips the client round trips. */
  initial?: BuilderData;
}): ReactNode {
  const { state, reload, setData } = useResource(() => loadBuilder(dashboardId, workspaceId), initial);
  return (
    <section data-testid={editable ? 'dashboard-builder' : 'dashboard-view'}>
      <ResourceView state={state} reload={reload} loadingLabel="Loading dashboard">
        {(data) => (
          <BuilderBody
            slug={slug}
            workspaceId={workspaceId}
            editable={editable}
            data={data}
            reload={reload}
            setData={setData}
          />
        )}
      </ResourceView>
    </section>
  );
}

function BuilderBody({
  slug,
  workspaceId,
  editable,
  data,
  reload,
  setData,
}: {
  slug: string;
  workspaceId: string;
  editable: boolean;
  data: BuilderData;
  reload: () => void;
  setData: (d: BuilderData) => void;
}): ReactNode {
  const { dashboard, datasets } = data;
  // Last-used tenant for this workspace, so chart queries start at first paint instead of waiting
  // for the tenant list. A server snapshot of null keeps hydration identical to the server render.
  const storedRaw = useSyncExternalStore(
    noopSubscribe,
    () => readStorage(tenantStorageKey(workspaceId)),
    () => null,
  );
  const stored = useMemo(() => parseStoredTenant(storedRaw), [storedRaw]);
  const [picked, setPicked] = useState<PreviewTenant | null>(null);
  const tenant = picked ?? stored;
  const [rawFilters, setRawFilters] = useState<RawFilterValues>({});
  const [nonce, setNonce] = useState(0);
  const [editing, setEditing] = useState<ChartSpec | 'new' | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showSchedules, setShowSchedules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ClientError | null>(null);
  const [name, setName] = useState(dashboard.name);
  const { width, containerRef, mounted } = useContainerWidth();

  // Always the latest data, including optimistic edits not yet re-rendered; async callbacks read it
  // instead of their stale closure.
  const dataRef = useRef(data);
  useEffect(() => {
    // A reload that started before a newer write committed can resolve with an older version;
    // keep the newer state instead of regressing (which would cause a spurious version_conflict).
    if (data.dashboard.version < dataRef.current.dashboard.version) {
      setData(dataRef.current);
      return;
    }
    dataRef.current = data;
  });
  const commit = useCallback(
    (next: BuilderData) => {
      dataRef.current = next;
      setData(next);
    },
    [setData],
  );
  const pendingLayout = useRef<UpdateLayoutRequest | null>(null);
  const layoutTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drainRef = useRef<Promise<void> | null>(null);

  /** Sends the latest queued layout, one request at a time, merging each returned version. */
  const drain = useCallback(async (): Promise<void> => {
    for (;;) {
      const req = pendingLayout.current;
      if (!req) return;
      pendingLayout.current = null;
      const r = await dashboardsApi.layout(dataRef.current.dashboard.id, req);
      if (!r.ok) {
        pendingLayout.current = null;
        setError(r.error);
        reload();
        return;
      }
      if (r.data === undefined) {
        if (pendingLayout.current === null) reload();
      } else {
        commit(withVersion(dataRef.current, r.data));
      }
    }
  }, [commit, reload]);

  /** Sends any debounced layout now and resolves once nothing is queued or in flight. */
  const flushLayout = useCallback(async (): Promise<void> => {
    if (layoutTimer.current !== null) {
      clearTimeout(layoutTimer.current);
      layoutTimer.current = null;
    }
    if (drainRef.current === null && pendingLayout.current !== null) {
      drainRef.current = drain().finally(() => {
        drainRef.current = null;
      });
    }
    while (drainRef.current !== null) await drainRef.current;
  }, [drain]);

  // Persist a pending layout if the user navigates away mid-debounce.
  useEffect(() => () => void flushLayout(), [flushLayout]);

  const usedDatasets = useMemo(() => dashboardDatasets(dashboard, datasets), [dashboard, datasets]);
  const tenantDatasetIds = useMemo(() => usedDatasets.map((d) => d.id), [usedDatasets]);
  const filterValues = useMemo(
    () => cleanFilterValues(dashboard.filters, rawFilters),
    [dashboard.filters, rawFilters],
  );
  const onTenant = useCallback(
    (t: PreviewTenant | null) => {
      setPicked(t);
      const raw = serializeTenant(t);
      if (raw !== null) writeStorage(tenantStorageKey(workspaceId), raw);
    },
    [workspaceId],
  );
  // Overlap the ECharts download with the data requests instead of starting it after the first result.
  const canvasNeeded = needsCanvas(dashboard.charts);
  useEffect(() => {
    if (canvasNeeded) preloadChartCanvas();
  }, [canvasNeeded]);
  const layout = useMemo(() => chartsToLayout(dashboard.charts), [dashboard.charts]);
  const checklist = useMemo(() => publishChecklist(dashboard, datasets), [dashboard, datasets]);
  const published = dashboard.status === 'published';
  const stacked = mounted && width < STACK_BELOW_PX;

  /**
   * Runs a write after any queued layout has landed (so the version it sends is current), merges
   * the returned `version` when present, then reloads for server-side normalisation.
   */
  async function mutate(fn: () => Promise<ApiResult<unknown>>): Promise<ClientError | null> {
    setBusy(true);
    setError(null);
    await flushLayout();
    const r = await fn();
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      if (r.error.code === 'version_conflict') reload();
      return r.error;
    }
    if (typeof r.data === 'number') commit(withVersion(dataRef.current, r.data));
    reload();
    return null;
  }

  async function saveChart(body: CreateChartRequest, chartId: string | null): Promise<ClientError | null> {
    const err = await mutate(() =>
      chartId ? dashboardsApi.updateChart(dashboard.id, chartId, body) : dashboardsApi.addChart(dashboard.id, body),
    );
    if (!err) setEditing(null);
    return err;
  }

  async function removeChart(c: ChartSpec) {
    if (!window.confirm(`Remove chart "${c.title}"?`)) return;
    await mutate(() => dashboardsApi.removeChart(dashboard.id, c.id));
  }

  async function saveFilters(filters: DashboardFilter[]) {
    const err = await mutate(() => dashboardsApi.update(dashboard.id, { filters, version: dataRef.current.dashboard.version }));
    if (!err) setShowFilters(false);
  }

  async function rename() {
    const next = name.trim();
    if (next === '' || next === dashboard.name) {
      setName(dashboard.name);
      return;
    }
    const err = await mutate(() => dashboardsApi.update(dashboard.id, { name: next, version: dataRef.current.dashboard.version }));
    if (err) setName(dashboard.name);
  }

  function onLayoutStop(next: Layout) {
    if (!editable) return;
    const current = dataRef.current;
    const req = layoutChanges(current.dashboard.charts, next);
    if (!req) return;
    // Optimistic: show the new positions now; persist the latest layout after a short quiet period.
    commit({ ...current, dashboard: { ...current.dashboard, charts: applyLayout(current.dashboard.charts, next) } });
    pendingLayout.current = req;
    if (layoutTimer.current !== null) clearTimeout(layoutTimer.current);
    layoutTimer.current = setTimeout(() => void flushLayout(), LAYOUT_DEBOUNCE_MS);
  }

  const conflict = error?.code === 'version_conflict';

  return (
    <>
      <PageHeader
        breadcrumb={<Crumbs items={[{ label: 'Dashboards', href: `/app/${slug}/dashboards` }, { label: dashboard.name }]} />}
        title={dashboard.name}
        description={editable ? 'Drag charts by their title to rearrange; drag a corner to resize.' : 'Read-only view'}
        actions={
          <>
            <Badge tone={published ? 'ok' : 'neutral'} testId="dashboard-status">
              {published ? 'published' : 'draft'}
            </Badge>
            {editable ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="add-chart"
                  onClick={() => setEditing('new')}
                  disabled={datasets.length === 0}
                >
                  <Plus aria-hidden="true" />
                  Add chart
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="edit-filters"
                  onClick={() => setShowFilters((s) => !s)}
                  aria-expanded={showFilters}
                >
                  <SlidersHorizontal aria-hidden="true" />
                  Filters
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="edit-schedules"
                  onClick={() => setShowSchedules((s) => !s)}
                  aria-expanded={showSchedules}
                >
                  <CalendarClock aria-hidden="true" />
                  Schedules
                </Button>
                {published ? (
                  <Button
                    type="button"
                    variant="outline"
                    data-testid="unpublish"
                    disabled={busy}
                    onClick={() => void mutate(() => dashboardsApi.unpublish(dashboard.id))}
                  >
                    Unpublish
                  </Button>
                ) : (
                  <Button
                    type="button"
                    data-testid="publish"
                    disabled={busy || checklist.length > 0}
                    onClick={() => void mutate(() => dashboardsApi.publish(dashboard.id))}
                  >
                    {busy ? 'Working…' : 'Publish'}
                  </Button>
                )}
              </>
            ) : null}
          </>
        }
      />
      {editable ? (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label htmlFor="dashboard-name" className="text-sm font-medium text-foreground">
            Rename
          </label>
          <input
            id="dashboard-name"
            data-testid="dashboard-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void rename()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className={`${inputClass} !w-auto min-w-0 max-w-full sm:min-w-64 text-base font-semibold`}
          />
          <Link href={`/app/${slug}/dashboards/${dashboard.id}/view`} className={buttonVariants({ variant: 'ghost' })}>
            <Eye aria-hidden="true" />
            Open read-only view
          </Link>
        </div>
      ) : null}

      {editable && !published && checklist.length > 0 ? (
        <ul className="mb-4 list-disc rounded-lg border bg-card py-3 pr-4 pl-8 text-muted-foreground" data-testid="publish-checklist">
          {checklist.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <Alert variant="destructive" data-testid="builder-error" data-error-code={error.code} className="mb-4">
          <AlertDescription>
            <p>{describeError(error)}</p>
            {error.code === 'publish_blocked' ? <p className="mt-1">Fix the items above, then publish again.</p> : null}
            {conflict ? <p className="mt-1">The latest version has been loaded. Your change was not saved; try again.</p> : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card p-3">
        <TenantPicker datasetIds={tenantDatasetIds} value={tenant} onChange={onTenant} />
        <FilterBar filters={dashboard.filters} values={rawFilters} onChange={setRawFilters} />
        <div>
          <Button
            type="button"
            variant="outline"
            data-testid="refresh-dashboard"
            onClick={() => setNonce((n) => n + 1)}
            disabled={tenant === null}
          >
            Refresh data
          </Button>
        </div>
      </div>

      {editable && showFilters ? (
        <div className="mb-4">
          <FilterEditor
            filters={dashboard.filters}
            datasets={usedDatasets}
            saving={busy}
            onSave={(f) => void saveFilters(f)}
            onClose={() => setShowFilters(false)}
          />
        </div>
      ) : null}

      {editable && showSchedules ? (
        <ReportSchedulesPanel
          dashboardId={dashboard.id}
          defaultTenantValue={tenant?.mode === 'value' ? String(tenant.value) : ''}
          onClose={() => setShowSchedules(false)}
        />
      ) : null}

      <div ref={containerRef} data-testid="dashboard-grid">
        {!mounted ? (
          <LoadingState label="Preparing layout" />
        ) : dashboard.charts.length === 0 ? (
          <div data-testid="state-empty">
            <UiEmptyState icon={LayoutDashboard} title="This dashboard has no charts">
              {editable
                ? datasets.length === 0
                  ? 'Create a dataset first, then add charts here.'
                  : 'Use Add chart to build your first chart.'
                : 'An editor has not added any charts yet.'}
            </UiEmptyState>
          </div>
        ) : stacked ? (
          <ul className="flex flex-col gap-3">
            {dashboard.charts.map((c) => (
              <li key={c.id}>
                <ChartCard
                  chart={c}
                  tenant={tenant}
                  filterValues={filterValues}
                  nonce={nonce}
                  heightPx={260}
                  editable={editable}
                  onEdit={() => setEditing(c)}
                  onRemove={() => void removeChart(c)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <ReactGridLayout
            width={width}
            layout={layout}
            gridConfig={{ cols: GRID_COLS, rowHeight: ROW_HEIGHT, margin: [GRID_MARGIN, GRID_MARGIN] }}
            dragConfig={{ enabled: editable, handle: '.chart-drag-handle', cancel: 'button' }}
            resizeConfig={{ enabled: editable }}
            compactor={verticalCompactor}
            onDragStop={(l) => onLayoutStop(l)}
            onResizeStop={(l) => onLayoutStop(l)}
          >
            {dashboard.charts.map((c) => (
              <div key={c.id}>
                <ChartCard
                  chart={c}
                  tenant={tenant}
                  filterValues={filterValues}
                  nonce={nonce}
                  heightPx={chartHeightPx(c.position.h)}
                  editable={editable}
                  onEdit={() => setEditing(c)}
                  onRemove={() => void removeChart(c)}
                />
              </div>
            ))}
          </ReactGridLayout>
        )}
      </div>

      {editable && editing !== null ? (
        <ChartEditor
          workspaceId={workspaceId}
          dashboardId={dashboard.id}
          datasets={datasets}
          chart={editing === 'new' ? null : editing}
          existing={dashboard.charts}
          previewTenant={tenant}
          onSave={saveChart}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}
