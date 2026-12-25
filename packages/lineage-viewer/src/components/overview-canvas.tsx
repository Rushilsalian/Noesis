'use client';

import Sigma from 'sigma';
import type { NodeDisplayData, PartialButFor } from 'sigma/types';
import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState, type KeyboardEvent } from 'react';
import { buttonVariants } from '@noesis/ui/components/button';
import type { GraphIndex } from '../model';
import { fitFactor, lodEquals, overviewLod, sizeDivisor, visibleClusterLabels, type LabelCandidate, type OverviewLod } from '../overview/lod';
import { NODE_SPACING, type OverviewCluster } from '../overview/model';
import { domTokenResolver, resolvePalette, type OverviewPalette } from '../overview/palette';
import {
  type OverviewEdgeAttributes,
  type OverviewNodeAttributes,
  applyClusterPositions,
  showEdgesOf,
  addIncidentEdges,
  applyPalette,
  buildSigmaGraph,
  edgeColor,
  type OverviewSigmaGraph,
} from '../overview/sigma-graph';
import type { OverviewStore } from '../overview/store';

const buttonClass = buttonVariants({ variant: 'outline' });
const smallButtonClass = buttonVariants({ variant: 'outline', size: 'sm' });

const LEGEND = [
  ['table', 'bg-chart-1'],
  ['view', 'bg-chart-3'],
  ['procedure', 'bg-chart-2'],
  ['function', 'bg-chart-5'],
  ['trigger', 'bg-chart-4'],
  ['script', 'bg-chart-6'],
] as const;

export interface OverviewCanvasProps {
  index: GraphIndex;
  store: OverviewStore;
  /** Nodes passing the filters; the others are hidden. */
  visible: ReadonlySet<string>;
  selectedId: string | null;
  /** Moves the camera to a node; `n` makes repeated requests for the same node distinct. */
  jump: { id: string; n: number } | null;
  onSelect(id: string | null): void;
  onOpenCluster(cluster: OverviewCluster): void;
  onOpenNeighbourhood(id: string): void;
  /** First frame painted (the overview is interactive). */
  onFirstRender(): void;
}

const fmt = (n: number): string => n.toLocaleString('en-US');

/** Reads the palette from CSS tokens now and again whenever the theme changes. */
function usePalette(): OverviewPalette | null {
  const [palette, setPalette] = useState<OverviewPalette | null>(null);
  useEffect(() => {
    const resolver = domTokenResolver(document.body);
    const update = (): void => setPalette(resolvePalette(resolver));
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', update);
    return () => {
      observer.disconnect();
      media.removeEventListener('change', update);
      resolver.dispose();
    };
  }, []);
  return palette;
}

function drawHover(
  context: CanvasRenderingContext2D,
  data: PartialButFor<NodeDisplayData, 'x' | 'y' | 'size' | 'label' | 'color'>,
  palette: OverviewPalette,
  font: string,
): void {
  const label = data.label;
  if (!label) return;
  const size = 13;
  context.font = `600 ${size}px ${font}`;
  const textWidth = context.measureText(label).width;
  const pad = 6;
  const w = textWidth + pad * 2;
  const h = size + pad * 1.4;
  const x = data.x + data.size + 4;
  const y = data.y - h / 2;
  context.fillStyle = palette.surface;
  context.strokeStyle = palette.border;
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(x, y, w, h, 4);
  context.fill();
  context.stroke();
  context.fillStyle = palette.label;
  context.textBaseline = 'middle';
  context.fillText(label, x + pad, data.y);
  context.beginPath();
  context.arc(data.x, data.y, data.size + 1.5, 0, Math.PI * 2);
  context.strokeStyle = palette.selected;
  context.lineWidth = 2;
  context.stroke();
}

interface ClusterLabel {
  cluster: OverviewCluster;
  /** Pixels available before the label runs into the next cluster. */
  room: number;
  x: number;
  y: number;
}

const hideEdge = <T extends object>(_edge: string, data: T): T => ({ ...data, hidden: true });

type OverviewSigma = Sigma<OverviewNodeAttributes, OverviewEdgeAttributes>;

/** Ids of the visible objects inside the viewport. */
function nodesInView(sigma: OverviewSigma, graph: OverviewSigmaGraph): string[] {
  const { width, height } = sigma.getDimensions();
  const a = sigma.viewportToGraph({ x: 0, y: 0 });
  const b = sigma.viewportToGraph({ x: width, y: height });
  const [left, right] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [low, high] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  return graph.filterNodes((_id, n) => !n.hidden && n.x >= left && n.x <= right && n.y >= low && n.y <= high);
}

const MIN_LABEL_WIDTH = 72;
const MAX_LABEL_WIDTH = 192;
/** Narrower labels leave out the object count, which is also in the tooltip and the list. */
const MIN_COUNT_ROOM = 120;
const LABEL_SETTLE_MS = 140;
const MOVING_SETTLE_MS = 120;
const PAN_STEP = 0.08;

/**
 * WebGL overview of a large graph (sigma + graphology): schemas are placed by ELK, objects inside
 * a schema by ForceAtlas2 (in a worker). Names appear only when zoomed in. A text list of the schemas
 * stands in for the canvas for keyboard and screen reader users.
 */
export function OverviewCanvas({
  index,
  store,
  visible,
  selectedId,
  jump,
  onSelect,
  onOpenCluster,
  onOpenNeighbourhood,
  onFirstRender,
}: OverviewCanvasProps) {
  const summaryId = useId();
  const listId = useId();
  const palette = usePalette();
  const paletteRef = useRef<OverviewPalette | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const sigmaRef = useRef<OverviewSigma | null>(null);
  const graphRef = useRef<OverviewSigmaGraph | null>(null);
  const lodRef = useRef<OverviewLod>(overviewLod(1));
  const callbacks = useRef({ onSelect, onFirstRender });
  const selectedRef = useRef(selectedId);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [labels, setLabels] = useState<ClusterLabel[]>([]);
  const [listOpen, setListOpen] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [edgesOn, setEdgesOn] = useState(false);

  useEffect(() => {
    callbacks.current = { onSelect, onFirstRender };
    paletteRef.current = palette;
    selectedRef.current = selectedId;
  });

  useEffect(() => store.subscribe(() => rerender()), [store]);

  const clusters = store.model.clusters;
  const status = store.status;

  // Create (and tear down) the sigma instance once the box layout is ready.
  const ready = status === 'ready' && palette !== null;
  useEffect(() => {
    const container = containerRef.current;
    const pal = paletteRef.current;
    const discs = store.discs;
    if (!ready || !container || !pal || !discs) return;
    let sigma: OverviewSigma | null = null;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let raf = 0;
    try {
      const graph = buildSigmaGraph(index, store.model, discs, store.local, pal, visible);
      const font = getComputedStyle(container).fontFamily || 'sans-serif';
      const lod = overviewLod(1);
      lodRef.current = lod;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const d of discs.values()) {
        minX = Math.min(minX, d.cx - d.r);
        minY = Math.min(minY, d.cy - d.r);
        maxX = Math.max(maxX, d.cx + d.r);
        maxY = Math.max(maxY, d.cy + d.r);
      }
      const pixelsPerUnit = Math.min(
        container.clientWidth / Math.max(maxX - minX, 1),
        container.clientHeight / Math.max(maxY - minY, 1),
      );
      // One node per (sqrt(pi) * NODE_SPACING)^2 of its disc.
      const fit = fitFactor(NODE_SPACING * Math.sqrt(Math.PI) * pixelsPerUnit);
      const live: OverviewSigma = new Sigma(graph, container, {
        zoomToSizeRatioFunction: (ratio) => sizeDivisor(ratio, fit),
        renderLabels: lod.nodeLabels,
        hideEdgesOnMove: true,
        hideLabelsOnMove: true,
        zIndex: true,
        labelFont: font,
        labelSize: 12,
        labelColor: { color: pal.label },
        labelDensity: 1,
        labelGridCellSize: 110,
        labelRenderedSizeThreshold: 0,
        defaultEdgeColor: edgeColor(pal),
        edgeReducer: hideEdge,
        defaultNodeColor: pal.types.table,
        minCameraRatio: 0.008,
        maxCameraRatio: 1.6,
        defaultDrawNodeHover: (ctx, data) => {
          const current = paletteRef.current;
          if (current) drawHover(ctx, data, current, font);
        },
      });
      sigma = live;
      // Keep the view still while ForceAtlas2 moves nodes around inside their schemas.
      if (Number.isFinite(minX)) live.setCustomBBox({ x: [minX, maxX], y: [minY, maxY] });
      sigmaRef.current = live;
      graphRef.current = graph;

      const computeLabels = (): void => {
        const { width, height } = live.getDimensions();
        const candidates: (LabelCandidate & { cluster: OverviewCluster; room: number })[] = [];
        for (const cluster of store.model.clusters) {
          const disc = discs.get(cluster.key);
          if (!disc) continue;
          const p = live.graphToViewport({ x: disc.cx, y: disc.cy });
          const edge = live.graphToViewport({ x: disc.cx + disc.r, y: disc.cy });
          const room = Math.max(MIN_LABEL_WIDTH, 2 * Math.abs(edge.x - p.x));
          candidates.push({ key: cluster.key, count: cluster.count, x: p.x, y: p.y, cluster, room });
        }
        const shown = lodRef.current.clusterLabels ? visibleClusterLabels(candidates, width, height) : [];
        const byKey = new Map(candidates.map((c) => [c.key, c]));
        setLabels(
          shown.flatMap((c) => {
            const found = byKey.get(c.key);
            return found ? [{ cluster: found.cluster, room: found.room, x: c.x, y: c.y }] : [];
          }),
        );
        if (overlayRef.current) overlayRef.current.style.visibility = 'visible';
      };

      // Sigma looks up the node under the pointer on every mouse move by reading a pixel back from the GPU,
      // which stalls the frame. While the camera is moving (drag, wheel) the lookup is skipped.
      let cameraMoving = false;
      let hoverResult: string | null = null;
      // getNodeAtPosition is not in sigma's public typings, but it is what its own mouse handlers call.
      const patched = live as unknown as { getNodeAtPosition(position: { x: number; y: number }): string | null };
      const lookup = patched.getNodeAtPosition.bind(live);
      patched.getNodeAtPosition = (position) => {
        if (cameraMoving) return hoverResult;
        hoverResult = lookup(position);
        return hoverResult;
      };
      let movingTimer: ReturnType<typeof setTimeout> | undefined;
      live.getCamera().on('updated', () => {
        cameraMoving = true;
        clearTimeout(movingTimer);
        movingTimer = setTimeout(() => {
          cameraMoving = false;
        }, MOVING_SETTLE_MS);
        const next = overviewLod(live.getCamera().ratio);
        if (!lodEquals(next, lodRef.current)) {
          lodRef.current = next;
          live.setSetting('renderLabels', next.nodeLabels);
          setEdgesOn(next.edges);
        }
        if (overlayRef.current) overlayRef.current.style.visibility = 'hidden';
        clearTimeout(settle);
        settle = setTimeout(() => {
          computeLabels();
          if (lodRef.current.edges && selectedRef.current === null) showEdgesOf(graph, index, nodesInView(live, graph));
        }, LABEL_SETTLE_MS);
      });
      live.on('clickNode', ({ node }) => callbacks.current.onSelect(node));
      live.on('clickStage', () => callbacks.current.onSelect(null));
      live.on('enterNode', () => {
        container.style.cursor = 'pointer';
      });
      live.on('leaveNode', () => {
        container.style.cursor = '';
      });
      live.once('afterRender', () => {
        raf = requestAnimationFrame(() => {
          computeLabels();
          callbacks.current.onFirstRender();
        });
      });

      const unsubscribe = store.subscribe((event) => {
        if (event.type !== 'cluster') return;
        const disc = discs.get(store.model.clusters[event.clusterIndex]?.key ?? '');
        if (disc) applyClusterPositions(graph, index, store.model, event.clusterIndex, disc, store.local);
      });
      return () => {
        unsubscribe();
        cancelAnimationFrame(raf);
        clearTimeout(settle);
        clearTimeout(movingTimer);
        live.kill();
        sigmaRef.current = null;
        graphRef.current = null;
      };
    } catch (error) {
      sigma?.kill();
      console.error('overview failed', error);
      const message = error instanceof Error ? error.message : 'WebGL is not available';
      queueMicrotask(() => setWebglError(message));
      return undefined;
    }
    // `visible` is applied by its own effect; the instance must not be rebuilt for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, store, index]);

  // Theme change: recolour without rebuilding.
  useEffect(() => {
    const sigma = sigmaRef.current;
    const graph = graphRef.current;
    if (!sigma || !graph || !palette) return;
    applyPalette(graph, palette);
    sigma.setSetting('defaultEdgeColor', edgeColor(palette));
    sigma.setSetting('labelColor', { color: palette.label });
  }, [palette]);

  // Filters: hide what does not pass.
  const appliedVisible = useRef(visible);
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph || appliedVisible.current === visible) return;
    appliedVisible.current = visible;
    graph.updateEachNodeAttributes((id, attr) => ({ ...attr, hidden: !visible.has(id) }));
  }, [visible, ready]);

  // Selection: dim everything but the node, its neighbours and their edges.
  const neighbours = useMemo(() => {
    const set = new Set<string>();
    if (selectedId === null) return set;
    for (const e of index.outEdges.get(selectedId) ?? []) set.add(e.to);
    for (const e of index.inEdges.get(selectedId) ?? []) set.add(e.from);
    return set;
  }, [index, selectedId]);
  useEffect(() => {
    const sigma = sigmaRef.current;
    const graph = graphRef.current;
    if (!sigma || !graph || !palette) return;
    if (selectedId === null) {
      if (edgesOn) showEdgesOf(graph, index, nodesInView(sigma, graph));
      sigma.setSetting('nodeReducer', null);
      sigma.setSetting('edgeReducer', edgesOn ? null : hideEdge);
      return;
    }
    addIncidentEdges(graph, index, selectedId);
    sigma.setSetting('nodeReducer', (id, data) => {
      if (id === selectedId) {
        return { ...data, color: palette.selected, size: data.size * 2, highlighted: true, forceLabel: true, zIndex: 2 };
      }
      if (neighbours.has(id)) return { ...data, forceLabel: true, zIndex: 1 };
      return { ...data, color: palette.dim, label: null };
    });
    sigma.setSetting('edgeReducer', (_edge, data) => {
      const [source, target] = graph.extremities(_edge);
      return source === selectedId || target === selectedId
        ? { ...data, color: palette.edgeActive, size: 1, zIndex: 1 }
        : { ...data, hidden: true };
    });
  }, [selectedId, neighbours, palette, ready, edgesOn, index]);

  // Search / "go to": fly to a node.
  useEffect(() => {
    const sigma = sigmaRef.current;
    if (!sigma || !jump) return;
    const graph = graphRef.current;
    if (!graph?.hasNode(jump.id)) return;
    // Not getNodeDisplayData: right after a selection sigma still holds unprojected positions there.
    const at = sigma.viewportToFramedGraph(sigma.graphToViewport(graph.getNodeAttributes(jump.id)));
    void sigma.getCamera().animate({ x: at.x, y: at.y, ratio: 0.04 }, { duration: 350 });
  }, [jump, ready]);

  const camera = useCallback(() => sigmaRef.current?.getCamera() ?? null, []);
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const cam = camera();
      if (!cam) return;
      const { x, y, ratio } = cam.getState();
      const step = PAN_STEP * ratio;
      let handled = true;
      switch (event.key) {
        case 'ArrowLeft':
          cam.setState({ x: x - step });
          break;
        case 'ArrowRight':
          cam.setState({ x: x + step });
          break;
        case 'ArrowUp':
          cam.setState({ y: y + step });
          break;
        case 'ArrowDown':
          cam.setState({ y: y - step });
          break;
        case '+':
        case '=':
          void cam.animatedZoom({ duration: 150 });
          break;
        case '-':
          void cam.animatedUnzoom({ duration: 150 });
          break;
        case '0':
          void cam.animatedReset({ duration: 200 });
          break;
        case 'Enter':
          if (selectedId !== null) onOpenNeighbourhood(selectedId);
          else handled = false;
          break;
        default:
          handled = false;
      }
      if (handled) event.preventDefault();
    },
    [camera, onOpenNeighbourhood, selectedId],
  );

  const selectedNode = selectedId !== null ? index.nodeById.get(selectedId) : undefined;
  const totalNodes = index.graph.nodes.length;
  // Large schemas are split into parts, so the list then holds groups rather than schemas.
  const split = clusters.some((c) => c.part);
  const oneSchema = index.schemas.length === 1;
  const [one, many] = split ? ['group', 'groups'] : ['schema', 'schemas'];
  const noun = clusters.length === 1 ? one : many;
  const largest = clusters
    .toSorted((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((c) => `${c.label} (${fmt(c.count)})`)
    .join(', ');
  const summary =
    `Overview of ${fmt(totalNodes)} objects and ${fmt(index.graph.edges.length)} dependencies in ${fmt(clusters.length)} ` +
    `${noun}. Largest: ${largest}. ` +
    `Use the ${one} list to open a ${one}, or search to jump to an object. ` +
    'With the map focused: arrow keys pan, plus and minus zoom, zero resets, Enter opens the selected object’s neighbourhood.';
  const listed = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q === '' ? clusters : clusters.filter((c) => c.label.toLowerCase().includes(q));
  }, [clusters, filter]);

  return (
    <div className="relative h-full min-h-72 w-full overflow-hidden bg-background">
      <p id={summaryId} className="sr-only">
        {summary}
      </p>
      <div
        role="group"
        aria-roledescription="graph overview"
        aria-label={`Overview map of ${fmt(totalNodes)} objects in ${fmt(clusters.length)} ${many}`}
        aria-describedby={summaryId}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="absolute inset-0 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <div ref={containerRef} className="absolute inset-0" />
        <div
          ref={overlayRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {labels.map(({ cluster, room, x, y }) => (
            <button
              key={cluster.key}
              type="button"
              tabIndex={-1}
              title={`Open ${cluster.label} (${fmt(cluster.count)} objects)`}
              onClick={() => onOpenCluster(cluster)}
              style={{ left: x, top: y, maxWidth: Math.min(room, MAX_LABEL_WIDTH) }}
              className="pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 gap-1 rounded-md border bg-card/90 px-2 py-0.5 text-caption text-foreground shadow-sm hover:bg-accent"
            >
              <span className="truncate">{cluster.part && oneSchema ? cluster.label.slice(cluster.part.schema.length + 2) : cluster.label}</span>
              {room >= MIN_COUNT_ROOM ? (
                <span className="shrink-0 text-muted-foreground tabular-nums">{fmt(cluster.count)}</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className="absolute left-3 top-3 z-10 flex max-h-[calc(100%-1.5rem)] max-w-[min(20rem,calc(100%-1.5rem))] flex-col gap-2">
        <div className="rounded-md border bg-card/95 p-2 shadow-sm">
          <button
            type="button"
            className={smallButtonClass}
            aria-expanded={listOpen}
            aria-controls={listId}
            onClick={() => setListOpen((open) => !open)}
          >
            {split ? 'Groups' : 'Schemas'} ({fmt(clusters.length)})
          </button>
          <ul className="mt-2 hidden gap-x-3 gap-y-1 text-caption sm:flex sm:flex-wrap" aria-label="Object legend">
            {LEGEND.map(([type, dot]) => (
              <li key={type} className="flex items-center gap-1.5 text-foreground">
                <span aria-hidden="true" className={`size-2.5 rounded-full ${dot}`} />
                {type}
              </li>
            ))}
          </ul>
        </div>
        {listOpen ? (
          <section id={listId} aria-label={split ? 'Groups' : 'Schemas'} className="flex min-h-0 flex-col rounded-md border bg-card shadow-md">
            <label className="sr-only" htmlFor={`${listId}-filter`}>
              Filter {many}
            </label>
            <input
              id={`${listId}-filter`}
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Filter ${many}`}
              className="m-2 rounded-md border bg-background px-2 py-1 text-small text-foreground"
            />
            <ul className="min-h-0 flex-1 overflow-auto px-2 pb-2">
              {listed.length === 0 ? <li className="py-1 text-small text-muted-foreground">No {one} matches.</li> : null}
              {listed.map((c) => (
                <li key={c.key}>
                  <button
                    type="button"
                    onClick={() => onOpenCluster(c)}
                    className="flex w-full items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-left text-small text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="truncate">Open {c.label}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">{fmt(c.count)} objects</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <div className="absolute bottom-3 right-3 z-10 flex flex-col gap-2">
        <button type="button" className={buttonClass} aria-label="Zoom in" onClick={() => void camera()?.animatedZoom({ duration: 200 })}>
          +
        </button>
        <button type="button" className={buttonClass} aria-label="Zoom out" onClick={() => void camera()?.animatedUnzoom({ duration: 200 })}>
          &minus;
        </button>
        <button type="button" className={buttonClass} aria-label="Fit the whole graph" onClick={() => void camera()?.animatedReset({ duration: 250 })}>
          Fit
        </button>
      </div>

      {selectedNode ? (
        <div className="absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-7rem)] flex-wrap items-center gap-2 rounded-md border bg-card/95 p-2 text-small shadow-sm">
          <span className="truncate text-foreground">
            {selectedNode.schema}.{selectedNode.name}
          </span>
          <button type="button" className={smallButtonClass} onClick={() => onOpenNeighbourhood(selectedNode.id)}>
            Open neighbourhood
          </button>
        </div>
      ) : null}

      {status === 'layout' ? (
        <div role="status" className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 p-6 text-center">
          <div className="max-w-md rounded-lg border bg-card p-6 shadow-md">
            <p className="text-h3 text-foreground">Laying out {fmt(clusters.length)} {many}...</p>
            <p className="mt-2 text-small text-muted-foreground">{fmt(totalNodes)} objects. This happens in your browser.</p>
          </div>
        </div>
      ) : null}
      {status === 'error' || webglError ? (
        <div role="alert" className="absolute inset-x-0 top-14 z-10 mx-auto max-w-md rounded-lg border bg-card p-4 text-center shadow-md">
          <p className="text-h3 text-foreground">
            {webglError ? 'The map cannot be drawn here' : 'The overview layout failed'}
          </p>
          <p className="mt-1 text-small text-muted-foreground">
            {webglError
              ? 'WebGL is not available in this browser. Use the list to open one part of the graph.'
              : store.errorMessage}
          </p>
        </div>
      ) : null}
      {status === 'ready' && store.refinable > 0 && store.refined < store.refinable ? (
        <div
          role="status"
          className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-md bg-foreground px-3 py-1 text-caption text-background"
        >
          Refining layout, {fmt(store.refined)} of {fmt(store.refinable)} {many}
        </div>
      ) : null}
      <div aria-live="polite" className="sr-only">
        {selectedNode ? `Selected ${selectedNode.schema}.${selectedNode.name}` : ''}
      </div>
    </div>
  );
}
