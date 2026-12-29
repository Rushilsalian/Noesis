'use client';

import '@xyflow/react/dist/style.css';
import './flow-theme.css';
import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type OnNodesChange,
  type NodeMouseHandler,
  type Rect,
} from '@xyflow/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LineageGraph } from '@noesis/shared';
import { findUnused, type DiffNodeStatus } from './analysis';
import { buttonVariants } from '@noesis/ui/components/button';
import { DetailPanel } from './components/detail-panel';
import { FilterPanel } from './components/filter-panel';
import { CompactHoverLabel, hoverAnchor, type HoverTarget } from './components/hover-label';
import { NodeActionsContext, nodeTypes, type NodeActions } from './components/nodes';
import { SearchBox } from './components/search-box';
import { StatePanel } from './components/state-panel';
import { UnusedPanel, type UnusedState } from './components/unused-panel';
import {
  DEFAULT_PROGRESSIVE_HOPS,
  MAX_HOPS,
  computeView,
  isClusterId,
  type FocusDirection,
  type FocusState,
} from './clustering';
import {
  EMPTY_FILTERED,
  expandAllToggles,
  restrictFiltered,
  selectDetail,
  viewKindFor,
  type DetailTarget,
} from './detail-target';
import { DETAIL_MAX_NODES, OVERVIEW_THRESHOLD } from './overview/model';
import { useErState } from './er/use-er-state';
import { exportViewport, type ExportFormat } from './export-image';
import { applyFilters, createDefaultFilters, type Filters } from './filters';
import { EDGE_STYLES, connectedNodeIds, toFlowEdges, toFlowNodes, type LineageFlowNode } from './flow';
import { traceColumnImpact, type ColumnImpactDirection } from './impact';
import { getSharedLayoutCache } from './layout-cache';
import type { LayoutEngine } from './layout/types';
import { layoutBounds } from './layout/view-layout';
import { buildIndex, clusterKeyOf, type GraphIndex } from './model';
import type { OverviewCluster } from './overview/model';
import { OverviewStore } from './overview/store';
import { formatStats } from './stats';
import type { ForceRunner } from './worker/clients';
import { markClickReadyAfterPaint, markLineageInteractive, markLineageOpenIfMissing } from './perf';
import { useViewLayout } from './use-view-layout';

export interface LineageViewerCoreProps {
  graph: LineageGraph;
  /** Creates the layout engine (a Web Worker in the app). Called lazily, and again after a failure. */
  createEngine: () => LayoutEngine;
  /**
   * Creates the ForceAtlas2 runner used by the overview of graphs over 2,000 objects. Without it the
   * overview keeps its spiral placement inside each schema.
   */
  createForceRunner?: () => ForceRunner;
  /** sha-256 of the graph file when known; keys the layout cache. Falls back to a content hash. */
  sha256?: string | null;
  className?: string;
  /** File name (without extension) for PNG/SVG export. */
  exportName?: string;
  /** When comparing two graphs: each node's status, drawn as a coloured frame. */
  diffStatus?: ReadonlyMap<string, DiffNodeStatus>;
  /** Offers the ER diagram view. On unless the host turns it off, as the VS Code extension does. */
  erDiagram?: boolean;
}

const DIRECTION_LABEL: Record<FocusDirection, string> = {
  both: 'up and downstream',
  up: 'upstream',
  down: 'downstream',
};

const buttonClass = buttonVariants({ variant: 'outline' });
const smallButtonClass = buttonVariants({ variant: 'outline', size: 'sm' });

const MINIMAP_TYPE_COLOR: Record<string, string> = {
  table: 'var(--chart-1)',
  view: 'var(--chart-3)',
  procedure: 'var(--chart-2)',
  function: 'var(--chart-5)',
  trigger: 'var(--chart-4)',
  script: 'var(--chart-6)',
};

function minimapColor(node: LineageFlowNode): string {
  if (node.type === 'object') return MINIMAP_TYPE_COLOR[node.data.objectType] ?? 'var(--muted-foreground)';
  return 'var(--input)';
}

const LEGEND_TYPES = [
  ['table', 'bg-chart-1'],
  ['view', 'bg-chart-3'],
  ['procedure', 'bg-chart-2'],
  ['function', 'bg-chart-5'],
  ['trigger', 'bg-chart-4'],
  ['script', 'bg-chart-6'],
] as const;

// sigma touches WebGL globals when it is imported, so the overview is only loaded in the browser,
// when a large graph is actually opened (it is never rendered during server rendering).
const OverviewCanvas = lazy(() => import('./components/overview-canvas').then((m) => ({ default: m.OverviewCanvas })));

// Separate chunk in the web app: most visits never open the ER view.
const ErCanvas = lazy(() => import('./components/er-canvas').then((m) => ({ default: m.ErCanvas })));

const VIEW_MODES = [
  ['lineage', 'Lineage'],
  ['er', 'ER diagram'],
] as const;
type ViewMode = (typeof VIEW_MODES)[number][0];

const DEFAULT_DETAIL_HOPS = 2;
const fmtNumber = (n: number): string => n.toLocaleString('en-US');

/** Owns the overview layout for the life of the viewer so it survives switching to detail and back. */
function useOverviewStore(
  index: GraphIndex,
  cacheSha: string,
  createEngine: () => LayoutEngine,
  createForceRunner: (() => ForceRunner) | undefined,
  enabled: boolean,
): OverviewStore | null {
  const [store, setStore] = useState<OverviewStore | null>(null);
  const createEngineRef = useRef(createEngine);
  const createForceRef = useRef(createForceRunner);
  useEffect(() => {
    createEngineRef.current = createEngine;
    createForceRef.current = createForceRunner;
  });
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    let runner: ForceRunner | null = null;
    let created: OverviewStore | null = null;
    void getSharedLayoutCache().then((cache) => {
      if (cancelled) return;
      const next = new OverviewStore({
        graph: index.graph,
        sha: cacheSha,
        cache,
        runBoxes: async (request) => {
          const engine = createEngineRef.current();
          try {
            return await engine.layout(request);
          } finally {
            engine.dispose();
          }
        },
        ...(createForceRef.current
          ? {
              runForce: (input: Parameters<ForceRunner['run']>[0]) => {
                runner ??= createForceRef.current?.() ?? null;
                if (!runner) return Promise.reject(new Error('No force layout runner'));
                return runner.run(input);
              },
              cancelForce: () => runner?.cancel(),
              onIdle: () => {
                runner?.dispose();
                runner = null;
              },
            }
          : {}),
      });
      created = next;
      setStore(next);
      void next.start();
    });
    return () => {
      cancelled = true;
      created?.dispose();
      runner?.dispose();
      setStore(null);
    };
  }, [enabled, index, cacheSha]);
  return store;
}

function Viewer({
  index,
  cacheSha,
  createEngine,
  createForceRunner,
  exportName,
  diffStatus,
  erDiagram,
}: {
  index: GraphIndex;
  cacheSha: string;
  createEngine: () => LayoutEngine;
  createForceRunner: (() => ForceRunner) | undefined;
  exportName: string;
  diffStatus: ReadonlyMap<string, DiffNodeStatus> | undefined;
  erDiagram: boolean;
}) {
  const [filters, setFilters] = useState<Filters>(() => createDefaultFilters(index));
  const [mode, setMode] = useState<ViewMode>('lineage');
  const er = useErState(index, mode === 'er', filters.schemas);
  const [erBounds, setErBounds] = useState<Rect | null>(null);
  const [erJump, setErJump] = useState<{ id: string; n: number } | null>(null);
  const [toggles, setToggles] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [focus, setFocus] = useState<FocusState | null>(null);
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [progressiveHops, setProgressiveHops] = useState(DEFAULT_PROGRESSIVE_HOPS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [impactQuery, setImpactQuery] = useState<{
    nodeId: string;
    column: string;
    direction: ColumnImpactDirection;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [unusedOpen, setUnusedOpen] = useState(false);
  const [exportState, setExportState] = useState<'idle' | 'working' | { error: string }>('idle');
  const [detailTarget, setDetailTarget] = useState<DetailTarget | null>(null);
  const [jump, setJump] = useState<{ id: string; n: number } | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const pendingFit = useRef<string | null>(null);
  const needsFit = useRef(true);
  const { fitView } = useReactFlow();

  const filtered = useMemo(() => applyFilters(index, filters), [index, filters]);
  // Above 2,000 objects: WebGL overview, then React Flow detail for one schema group or neighbourhood.
  const kind = viewKindFor(filtered.nodeIds.size, detailTarget);
  const isLarge = index.graph.nodes.length > OVERVIEW_THRESHOLD;
  const overviewStore = useOverviewStore(index, cacheSha, createEngine, createForceRunner, isLarge);
  useEffect(() => {
    if (kind === 'detail') overviewStore?.pause();
    else overviewStore?.resume();
  }, [kind, overviewStore]);
  const detail = useMemo(
    () => (kind === 'detail' && detailTarget ? selectDetail(index, filtered, detailTarget) : null),
    [kind, detailTarget, index, filtered],
  );
  const viewFiltered = useMemo(() => {
    if (kind === 'overview') return EMPTY_FILTERED;
    if (kind === 'detail' && detail) return restrictFiltered(filtered, detail.ids);
    return filtered;
  }, [kind, detail, filtered]);
  const viewToggles = useMemo(
    () => (detail ? new Map([...expandAllToggles(index, detail.ids), ...toggles]) : toggles),
    [detail, index, toggles],
  );
  const view = useMemo(
    () =>
      computeView(index, viewFiltered, {
        toggles: viewToggles,
        focus: kind === 'standard' ? focus : null,
        anchorId,
        progressiveHops,
      }),
    [index, viewFiltered, viewToggles, kind, focus, anchorId, progressiveHops],
  );
  const layoutState = useViewLayout(view, cacheSha, createEngine, attempt, getSharedLayoutCache);
  const markedInteractive = useRef(false);
  const pendingClusterClick = useRef(false);
  const shown = layoutState.ready;

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoverTarget, setHoverTarget] = useState<HoverTarget | null>(null);
  /** Hover: highlight the node's edges and, when zoomed out, anchor a name label above it. */
  const onNodeMouseEnter = useCallback<NodeMouseHandler<LineageFlowNode>>((e, node) => {
    const objectId = isClusterId(node.id) ? null : node.id;
    setHoveredId(objectId);
    const el = e.target instanceof Element ? e.target.closest('.react-flow__node') : null;
    const container = el?.closest('.react-flow');
    if (objectId === null || node.type !== 'object' || !el || !container) {
      setHoverTarget(null);
      return;
    }
    const { label, schema, objectType, status } = node.data;
    setHoverTarget({
      label,
      schema,
      objectType,
      status,
      ...hoverAnchor(el.getBoundingClientRect(), container.getBoundingClientRect()),
    });
  }, []);
  const onNodeMouseLeave = useCallback(() => {
    setHoveredId(null);
    setHoverTarget(null);
  }, []);
  const baseNodes = useMemo(() => (shown ? toFlowNodes(shown.view, shown.layout, diffStatus) : []), [shown, diffStatus]);
  // Cross-schema edges are bundled; the individual ones appear for the selected/hovered node.
  const revealed = useMemo(() => {
    if (!shown) return [];
    return shown.view.crossEdges.filter(
      (e) =>
        (selectedId !== null && (e.from === selectedId || e.to === selectedId)) ||
        (hoveredId !== null && (e.from === hoveredId || e.to === hoveredId)),
    );
  }, [shown, selectedId, hoveredId]);
  const edges = useMemo(
    () => (shown ? toFlowEdges(shown.view, { revealed, selectedId }) : []),
    [shown, revealed, selectedId],
  );
  const activeImpact = useMemo(() => {
    if (!impactQuery || impactQuery.nodeId !== selectedId) return null;
    return traceColumnImpact(index.graph, impactQuery);
  }, [index.graph, impactQuery, selectedId]);

  const nodes = useMemo<LineageFlowNode[]>(() => {
    if (!shown || selectedId === null) return baseNodes;
    if (activeImpact !== null) {
      return baseNodes.map((n) => {
        if (n.type !== 'object') return n;
        if (n.id === selectedId) return { ...n, selected: true };
        return activeImpact.affectedNodeIds.has(n.id) ? n : { ...n, className: 'opacity-40' };
      });
    }
    const objectEdges = [...shown.view.edges.filter((e) => !e.aggregated), ...shown.view.crossEdges];
    const connected = connectedNodeIds(objectEdges, selectedId);
    return baseNodes.map((n) => {
      if (n.type !== 'object') return n;
      if (n.id === selectedId) return { ...n, selected: true };
      return connected.has(n.id) ? n : { ...n, className: 'opacity-40' };
    });
  }, [baseNodes, shown, selectedId, activeImpact]);

  // Computed on demand: the analysis only runs once the panel is opened.
  const unusedState = useMemo<UnusedState | null>(() => {
    if (!unusedOpen) return null;
    try {
      return { status: 'ready', report: findUnused(index.graph) };
    } catch (error) {
      return { status: 'error', message: error instanceof Error ? error.message : 'Unknown error' };
    }
  }, [unusedOpen, index.graph]);

  const selectedNode = selectedId !== null ? (index.nodeById.get(selectedId) ?? null) : null;

  // Performance mark: first layout applied and one frame painted.
  useEffect(() => {
    // The overview marks itself when sigma has painted (see onOverviewRendered).
    if (kind === 'overview' || layoutState.status !== 'ready' || markedInteractive.current) return;
    markedInteractive.current = true;
    requestAnimationFrame(markLineageInteractive);
  }, [layoutState.status, kind]);

  const onOverviewRendered = useCallback(() => {
    if (markedInteractive.current) return;
    markedInteractive.current = true;
    markLineageInteractive();
  }, []);

  // Performance mark: a cluster click has been laid out and painted.
  useEffect(() => {
    if (layoutState.status !== 'ready' || !pendingClusterClick.current) return;
    pendingClusterClick.current = false;
    markClickReadyAfterPaint();
  }, [layoutState.status, shown]);

  // Fit the viewport after a layout lands, when something asked for it.
  useEffect(() => {
    if (mode !== 'lineage' || layoutState.status !== 'ready') return;
    const target = pendingFit.current;
    if (target === null && !needsFit.current) return;
    pendingFit.current = null;
    needsFit.current = false;
    requestAnimationFrame(() => {
      void fitView(
        target !== null
          ? { nodes: [{ id: target }], duration: 250, maxZoom: 1, padding: 0.5 }
          : { duration: 0, padding: 0.1 },
      );
    });
  }, [layoutState.status, shown, fitView, mode]);

  const expandedNow = useMemo(
    () => new Map(view.clusters.map((c) => [c.key, c.expanded])),
    [view.clusters],
  );
  const toggleByView = useCallback(
    (key: string) => {
      pendingClusterClick.current = true;
      setToggles((prev) => new Map(prev).set(key, !(expandedNow.get(key) ?? false)));
    },
    [expandedNow],
  );
  const actions = useMemo<NodeActions>(() => ({ toggleCluster: toggleByView }), [toggleByView]);

  const openCluster = useCallback((cluster: OverviewCluster) => {
    pendingClusterClick.current = true;
    needsFit.current = true;
    setToggles(new Map());
    setDetailTarget({
      kind: 'cluster',
      key: cluster.key,
      label: cluster.part
        ? `${cluster.part.schema}, part ${cluster.part.number} of ${cluster.part.of}`
        : cluster.label,
      schemas: cluster.schemas,
      ...(cluster.part
        ? {
            nodeIds: new Set(
              Array.from(cluster.members, (at) => index.graph.nodes[at]?.id).filter((id) => id !== undefined),
            ),
          }
        : {}),
    });
  }, [index]);

  const openNeighbourhood = useCallback((nodeId: string, hops: number = DEFAULT_DETAIL_HOPS, direction: FocusDirection = 'both') => {
    pendingClusterClick.current = true;
    pendingFit.current = nodeId;
    setToggles(new Map());
    setSelectedId(nodeId);
    setDetailTarget({ kind: 'neighbourhood', nodeId, hops, direction });
  }, []);

  const backToOverview = useCallback(() => {
    needsFit.current = true;
    setToggles(new Map());
    setDetailTarget(null);
  }, []);

  const changeMode = useCallback((next: ViewMode) => {
    setMode(next);
    setUnusedOpen(false);
    setImpactQuery(null);
    needsFit.current = true; // the lineage canvas is mounted afresh when it comes back
  }, []);

  const goTo = useCallback(
    (id: string) => {
      const node = index.nodeById.get(id);
      if (!node) return;
      if (er !== null) {
        if (node.type === 'table') {
          setSelectedId(id);
          setErJump({ id, n: Date.now() });
          if (!er.selection.tables.some((t) => t.id === id)) er.setScope({ kind: 'table', id, hops: 1 });
          return;
        }
        changeMode('lineage'); // only tables exist in the ER view
      }
      if (kind === 'overview') {
        setSelectedId(id);
        setJump({ id, n: Date.now() });
        return;
      }
      if (kind === 'detail') {
        if (detail?.ids.has(id)) {
          setSelectedId(id);
          pendingFit.current = id;
        } else {
          openNeighbourhood(id, detailTarget?.kind === 'neighbourhood' ? detailTarget.hops : DEFAULT_DETAIL_HOPS);
        }
        return;
      }
      setToggles((prev) => new Map(prev).set(clusterKeyOf(node), true));
      setAnchorId(id);
      setSelectedId(id);
      setFocus((prev) => (prev !== null && !view.objects.some((o) => o.id === id) ? { ...prev, nodeId: id } : prev));
      pendingFit.current = id;
    },
    [index, view.objects, kind, detail, detailTarget, openNeighbourhood, er, changeMode],
  );

  const startFocus = useCallback(
    (nodeId: string, hops: number, direction: FocusDirection) => {
      if (mode === 'er') changeMode('lineage');
      if (kind !== 'standard') {
        openNeighbourhood(nodeId, hops, direction);
        return;
      }
      setFocus({ nodeId, hops, direction });
      setAnchorId(nodeId);
      pendingFit.current = nodeId;
    },
    [kind, openNeighbourhood, mode, changeMode],
  );

  const changeFilters = useCallback((next: Filters) => {
    setFilters(next);
    needsFit.current = true;
  }, []);

  const exitFocus = useCallback(() => {
    setFocus(null);
    needsFit.current = true;
  }, []);

  const setAllClusters = useCallback(
    (expanded: boolean) => {
      setToggles(new Map(index.schemas.map((s) => [s, expanded] as const)));
      needsFit.current = true;
    },
    [index],
  );

  const onNodesChange = useCallback<OnNodesChange<LineageFlowNode>>((changes) => {
    for (const change of changes.getByType('select')) {
      if (change.selected) {
        setSelectedId(change.id);
        markClickReadyAfterPaint();
      }
    }
  }, []);

  const onNodeClick = useCallback<NodeMouseHandler<LineageFlowNode>>((_event, node) => {
    if (!isClusterId(node.id)) {
      setSelectedId(node.id);
      markClickReadyAfterPaint();
    }
  }, []);

  const doExport = useCallback(
    async (format: ExportFormat) => {
      const viewportEl = rootRef.current?.querySelector<HTMLElement>('.react-flow__viewport') ?? null;
      const bounds = mode === 'er' ? erBounds : shown ? layoutBounds(shown.layout) : null;
      if (!viewportEl || !bounds) return;
      setExportState('working');
      try {
        // Two frames: the ER cards first redraw with every column, whatever the zoom.
        if (mode === 'er') await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        await exportViewport(viewportEl, bounds, format, mode === 'er' ? `${exportName}-er` : exportName);
        setExportState('idle');
      } catch (error) {
        setExportState({ error: error instanceof Error ? error.message : 'Export failed' });
      }
    },
    [shown, exportName, mode, erBounds],
  );

  // Shortcuts are page-wide while the viewer is mounted: / or Ctrl+K searches, Escape clears.
  const shortcutState = useRef({ selectedId, focus, detail: detailTarget });
  useEffect(() => {
    shortcutState.current = { selectedId, focus, detail: detailTarget };
  }, [selectedId, focus, detailTarget]);
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent): void {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const typing = target?.matches('input, select, textarea') ?? false;
      if ((event.key === '/' && !typing) || (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === 'Escape' && !typing) {
        const current = shortcutState.current;
        if (current.selectedId !== null) setSelectedId(null);
        else if (current.detail !== null) backToOverview();
        else if (current.focus !== null) exitFocus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exitFocus, backToOverview]);

  const isEmptyGraph = index.graph.nodes.length === 0;
  const noMatches = !isEmptyGraph && filtered.nodeIds.size === 0;
  const focusNode = view.focus ? index.nodeById.get(view.focus.nodeId) : undefined;
  const detailHops = detailTarget?.kind === 'neighbourhood' ? detailTarget.hops : null;
  const hopsValue = detailHops ?? (view.mode === 'progressive' ? progressiveHops : (focus?.hops ?? 1));

  function setHops(next: number): void {
    const hops = Math.max(1, Math.min(MAX_HOPS, next));
    if (detailHops !== null) {
      setDetailTarget((prev) => (prev?.kind === 'neighbourhood' ? { ...prev, hops } : prev));
      pendingClusterClick.current = true;
    } else if (view.mode === 'progressive') setProgressiveHops(hops);
    else setFocus((prev) => (prev ? { ...prev, hops } : prev));
    needsFit.current = true;
  }

  const stats =
    kind === 'overview'
      ? `${fmtNumber(filtered.nodeIds.size)} of ${fmtNumber(index.graph.nodes.length)} objects, ${fmtNumber(filtered.edges.length)} of ${fmtNumber(index.graph.edges.length)} edges (overview)`
      : formatStats(view, index.graph.nodes.length, index.graph.edges.length);
  const canExport = mode === 'er' ? erBounds !== null : shown !== null && kind !== 'overview';
  const exportHint = mode === 'lineage' && kind === 'overview' ? 'Open a schema or neighbourhood to export it' : undefined;
  const erTableIds = useMemo(
    () => (er ? new Set(er.model.tables.filter((t) => filters.schemas.has(t.schema)).map((t) => t.id)) : null),
    [er, filters.schemas],
  );
  const selectedKeys = useMemo(
    () => er?.relationships.filter((r) => r.child === selectedId || r.parent === selectedId),
    [er, selectedId],
  );
  const detailFocusNode = detailTarget?.kind === 'neighbourhood' ? index.nodeById.get(detailTarget.nodeId) : undefined;

  return (
    <NodeActionsContext.Provider value={actions}>
      <div
        ref={rootRef}
        className="flex h-full min-h-96 w-full flex-col bg-background text-foreground"
      >
        <section aria-label="Lineage tools" className="flex flex-wrap items-center gap-2 border-b bg-card p-2">
          {erDiagram ? (
          <div role="group" aria-label="View" className="inline-flex rounded-md border border-input bg-card p-0.5">
            {VIEW_MODES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => changeMode(value)}
                className="h-7 rounded-sm px-2.5 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              >
                {label}
              </button>
            ))}
          </div>
          ) : null}
          <SearchBox ref={searchRef} index={index} allowed={erTableIds ?? filtered.nodeIds} onSelect={goTo} />
          <FilterPanel
            index={index}
            filters={filters}
            onChange={changeFilters}
            expanded={expandedNow}
            onToggleCluster={toggleByView}
            schemasOnly={mode === 'er'}
          />
          {mode === 'lineage' ? (
          <button
            type="button"
            className={buttonClass}
            aria-pressed={unusedOpen}
            aria-controls="unused-panel"
            onClick={() => setUnusedOpen((open) => !open)}
          >
            Unused
          </button>
          ) : null}
          {mode === 'lineage' && kind === 'standard' && view.mode !== 'focus' ? (
            <>
              <button type="button" className={buttonClass} onClick={() => setAllClusters(true)}>
                Expand all
              </button>
              <button type="button" className={buttonClass} onClick={() => setAllClusters(false)}>
                Collapse all
              </button>
            </>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {mode === 'lineage' ? (
              <span className="hidden text-small text-muted-foreground tabular-nums lg:inline">{stats}</span>
            ) : null}
            <button
              type="button"
              className={buttonClass}
              disabled={!canExport || exportState === 'working'}
              title={exportHint}
              onClick={() => void doExport('png')}
            >
              Export PNG
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={!canExport || exportState === 'working'}
              title={exportHint}
              onClick={() => void doExport('svg')}
            >
              Export SVG
            </button>
          </div>
        </section>

        {mode === 'lineage' && kind === 'detail' && detailTarget ? (
          <div
            role="status"
            className="flex flex-wrap items-center gap-2 border-b border-primary/30 bg-primary/10 px-3 py-1.5 text-small text-foreground"
          >
            <span>
              {detailTarget.kind === 'cluster' ? 'Schema ' : `Neighbourhood, ${DIRECTION_LABEL[detailTarget.direction]}, ${detailTarget.hops} ${detailTarget.hops === 1 ? 'hop' : 'hops'} from `}
              <strong>
                {detailTarget.kind === 'cluster'
                  ? detailTarget.label
                  : detailFocusNode
                    ? `${detailFocusNode.schema}.${detailFocusNode.name}`
                    : detailTarget.nodeId}
              </strong>{' '}
              ({stats}
              {detail?.truncated ? `; limited to ${fmtNumber(DETAIL_MAX_NODES)} objects, the best connected ones` : ''}).
            </span>
            {detailTarget.kind === 'neighbourhood' ? (
              <>
                <button type="button" className={smallButtonClass} disabled={hopsValue <= 1} onClick={() => setHops(hopsValue - 1)}>
                  Fewer hops
                </button>
                <button type="button" className={smallButtonClass} disabled={hopsValue >= MAX_HOPS} onClick={() => setHops(hopsValue + 1)}>
                  More hops
                </button>
              </>
            ) : null}
            <button type="button" className={smallButtonClass} onClick={backToOverview}>
              Back to overview
            </button>
          </div>
        ) : null}

        {mode === 'lineage' && kind === 'standard' && view.mode !== 'clustered' && view.focus ? (
          <div
            role="status"
            className="flex flex-wrap items-center gap-2 border-b border-primary/30 bg-primary/10 px-3 py-1.5 text-small text-foreground"
          >
            <span>
              {view.mode === 'progressive'
                ? `Large graph: showing the ${view.focus.hops}-hop neighbourhood of `
                : `Focus: ${DIRECTION_LABEL[view.focus.direction]}, ${view.focus.hops} ${view.focus.hops === 1 ? 'hop' : 'hops'} from `}
              <strong>{focusNode ? `${focusNode.schema}.${focusNode.name}` : view.focus.nodeId}</strong> (
              {stats}
              {view.truncated ? '; cut off at the 2,000 node limit' : ''}).
            </span>
            <button type="button" className={smallButtonClass} disabled={hopsValue <= 1} onClick={() => setHops(hopsValue - 1)}>
              Fewer hops
            </button>
            <button type="button" className={smallButtonClass} disabled={hopsValue >= MAX_HOPS} onClick={() => setHops(hopsValue + 1)}>
              More hops
            </button>
            {view.mode === 'focus' ? (
              <button type="button" className={smallButtonClass} onClick={exitFocus}>
                Exit focus
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
          {unusedState ? (
            <UnusedPanel
              index={index}
              state={unusedState}
              exportName={exportName}
              onSelect={goTo}
              onClose={() => setUnusedOpen(false)}
            />
          ) : null}
          <div role="region" aria-label="Diagram" className="relative min-h-72 flex-1">
            {er !== null ? (
              <Suspense fallback={<StatePanel title="Preparing the ER diagram..." role="status" />}>
                <ErCanvas
                  er={er}
                  sha={cacheSha}
                  createEngine={createEngine}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  jump={erJump}
                  exporting={exportState === 'working'}
                  onBounds={setErBounds}
                  onResetFilters={() => changeFilters(createDefaultFilters(index))}
                  diffStatus={diffStatus}
                />
              </Suspense>
            ) : (
            <>
            {kind === 'overview' && !noMatches && overviewStore ? (
              <Suspense fallback={<StatePanel title="Preparing the overview..." role="status" />}>
              <OverviewCanvas
                index={index}
                store={overviewStore}
                visible={filtered.nodeIds}
                selectedId={selectedId}
                jump={jump}
                onSelect={setSelectedId}
                onOpenCluster={openCluster}
                onOpenNeighbourhood={openNeighbourhood}
                onFirstRender={onOverviewRendered}
              />
              </Suspense>
            ) : null}
            {kind !== 'overview' && shown && !isEmptyGraph && !noMatches ? (
              <ReactFlow<LineageFlowNode>
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onNodeClick={onNodeClick}
                onNodeMouseEnter={onNodeMouseEnter}
                onNodeMouseLeave={onNodeMouseLeave}
                onMoveStart={() => setHoverTarget(null)}
                onPaneClick={() => setSelectedId(null)}
                nodesDraggable={false}
                nodesConnectable={false}
                edgesFocusable={false}
                deleteKeyCode={null}
                onlyRenderVisibleElements
                minZoom={0.02}
                maxZoom={2}
                aria-label="Lineage graph"
              >
                <Background gap={24} size={1.2} />
                <CompactHoverLabel target={hoverTarget} />
                <Controls showInteractive={false} />
                {view.visibleObjectCount <= 500 ? (
                  <MiniMap<LineageFlowNode>
                    pannable
                    zoomable
                    ariaLabel="Graph overview"
                    nodeColor={minimapColor}
                    nodeStrokeColor="transparent"
                    maskColor="color-mix(in oklab, var(--background) 72%, transparent)"
                    maskStrokeColor="var(--primary)"
                    maskStrokeWidth={1.5}
                  />
                ) : null}
                <Panel
                  position="top-left"
                  className="hidden max-w-[calc(100%-1.5rem)] rounded-md border bg-card/95 p-2 text-caption shadow-sm sm:block"
                >
                  <ul className="mb-1.5 flex flex-wrap gap-x-3 gap-y-1" aria-label="Object legend">
                    {LEGEND_TYPES.map(([type, dot]) => (
                      <li key={type} className="flex items-center gap-1.5 text-foreground">
                        <span aria-hidden="true" className={`size-2.5 rounded-full ${dot}`} />
                        {type}
                      </li>
                    ))}
                  </ul>
                  <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Edge legend">
                    {Object.entries(EDGE_STYLES).map(([kind, style]) => (
                      <li key={kind} className="flex items-center gap-1.5 text-foreground">
                        <svg width="22" height="6" aria-hidden="true">
                          <line
                            x1="0"
                            y1="3"
                            x2="22"
                            y2="3"
                            style={{ stroke: style.stroke }}
                            strokeWidth="2"
                            strokeDasharray={style.dash}
                          />
                        </svg>
                        {kind}
                      </li>
                    ))}
                  </ul>
                </Panel>
              </ReactFlow>
            ) : null}

            {isEmptyGraph ? (
              <StatePanel title="This graph has no objects" role="status">
                The scan did not find any tables, views, procedures or functions.
              </StatePanel>
            ) : noMatches ? (
              <StatePanel title="No objects match the current filters" role="status">
                <button type="button" className={buttonClass} onClick={() => changeFilters(createDefaultFilters(index))}>
                  Reset filters
                </button>
              </StatePanel>
            ) : kind !== 'overview' && layoutState.status === 'error' ? (
              <StatePanel title="The layout could not be computed" role="alert">
                <p>{layoutState.message}</p>
                <button type="button" className={`${buttonClass} mt-3`} onClick={() => setAttempt((a) => a + 1)}>
                  Try again
                </button>
              </StatePanel>
            ) : kind === 'overview' && !overviewStore ? (
              <StatePanel title="Preparing the overview..." role="status" />
            ) : kind !== 'overview' && layoutState.status === 'loading' && !shown ? (
              <StatePanel title="Laying out the graph..." role="status" />
            ) : null}

            {kind !== 'overview' && layoutState.status === 'loading' && shown ? (
              <div
                role="status"
                className="absolute right-3 top-3 z-10 rounded-md bg-foreground px-3 py-1 text-caption text-background"
              >
                Updating layout...
              </div>
            ) : null}
            </>
            )}
            <div aria-live="polite" className="sr-only">
              {exportState === 'working' ? 'Exporting image' : ''}
              {typeof exportState === 'object' ? `Export failed: ${exportState.error}` : ''}
            </div>
            {typeof exportState === 'object' ? (
              <div
                role="alert"
                className="absolute bottom-3 right-3 z-10 rounded-md bg-danger px-3 py-1 text-caption text-danger-foreground"
              >
                Export failed: {exportState.error}
              </div>
            ) : null}
          </div>
          {selectedNode ? (
            <DetailPanel
              index={index}
              node={selectedNode}
              {...(selectedKeys !== undefined ? { relationships: selectedKeys } : {})}
              selectedImpactColumn={
                impactQuery && impactQuery.nodeId === selectedNode.id ? impactQuery.column : null
              }
              impactDirection={impactQuery?.direction ?? 'down'}
              onInspectColumnImpact={(col, dir = 'down') =>
                setImpactQuery(
                  col ? { nodeId: selectedNode.id, column: col, direction: dir } : null,
                )
              }
              onSelect={goTo}
              onFocus={startFocus}
              onClose={() => {
                setImpactQuery(null);
                setSelectedId(null);
              }}
            />
          ) : null}
        </div>
      </div>
    </NodeActionsContext.Provider>
  );
}

export function LineageViewerCore({
  graph,
  createEngine,
  createForceRunner,
  sha256,
  className,
  exportName,
  diffStatus,
  erDiagram = true,
}: LineageViewerCoreProps) {
  const index = useMemo(() => buildIndex(graph), [graph]);
  // Fallback only: hosts mark `lineage:open` before parsing (see markLineageOpen).
  useEffect(() => {
    markLineageOpenIfMissing();
  }, [graph]);
  return (
    <div className={className ?? 'h-full w-full'}>
      <ReactFlowProvider>
        <Viewer
          key={index.sha}
          index={index}
          cacheSha={sha256 ?? index.sha}
          createEngine={createEngine}
          createForceRunner={createForceRunner}
          exportName={exportName ?? 'lineage'}
          diffStatus={diffStatus}
          erDiagram={erDiagram}
        />
      </ReactFlowProvider>
    </div>
  );
}
