import type { LineageEdge, LineageEdgeKind, LineageNode } from '@noesis/shared';
import type { FilteredGraph } from './filters';
import { clusterKeyOf, type GraphIndex } from './model';

/** More filtered nodes than this and every schema starts collapsed. */
export const CLUSTER_THRESHOLD = 500;
/** More expanded (visible) nodes than this and the view switches to an N-hop neighbourhood. */
export const PROGRESSIVE_THRESHOLD = 2000;
export const DEFAULT_PROGRESSIVE_HOPS = 1;
export const MAX_HOPS = 6;

export type FocusDirection = 'both' | 'up' | 'down';

export interface FocusState {
  nodeId: string;
  hops: number;
  direction: FocusDirection;
}

export type ViewMode = 'clustered' | 'focus' | 'progressive';

export interface ViewObject {
  id: string;
  node: LineageNode;
  clusterKey: string;
}

export interface ViewCluster {
  /** React Flow id, `cluster:<key>`. */
  id: string;
  key: string;
  /** Number of filtered nodes in this schema (whole schema, even when only a part is shown). */
  total: number;
  /** Number of nodes shown in the view (equals total unless focus/progressive). */
  shown: number;
  expanded: boolean;
  statusCounts: { ok: number; partial: number; failed: number };
}

export interface ViewEdge {
  id: string;
  from: string;
  to: string;
  /** True when at least one end is a collapsed cluster. */
  aggregated: boolean;
  kinds: LineageEdgeKind[];
  /** Number of underlying edges. */
  count: number;
}

export interface ViewModel {
  mode: ViewMode;
  clusters: ViewCluster[];
  objects: ViewObject[];
  /** Edges drawn by default: inside a schema, to collapsed clusters, and bundled cross-schema edges. */
  edges: ViewEdge[];
  /** Individual object-to-object edges between different schemas (clustered mode only); revealed for the selected/hovered node. */
  crossEdges: ViewEdge[];
  /** Nodes passing the filters. */
  totalNodes: number;
  /** Real nodes drawn (objects). */
  visibleObjectCount: number;
  focus: FocusState | null;
  /** True when a neighbourhood was cut off at PROGRESSIVE_THRESHOLD nodes. */
  truncated: boolean;
}

export interface ViewOptions {
  /** Explicit user expand (true) / collapse (false) choices by cluster key. */
  toggles: ReadonlyMap<string, boolean>;
  focus: FocusState | null;
  /** Anchor for the automatic neighbourhood above PROGRESSIVE_THRESHOLD. */
  anchorId: string | null;
  progressiveHops: number;
}

export function clusterId(key: string): string {
  return `cluster:${key}`;
}

export function isClusterId(id: string): boolean {
  return id.startsWith('cluster:');
}

export function defaultExpanded(filteredCount: number): boolean {
  return filteredCount <= CLUSTER_THRESHOLD;
}

/**
 * Nodes within `hops` of the focus node, following edge direction per `direction`.
 * Stops adding nodes at `cap` (breadth-first, so nearer nodes win).
 */
export function neighbourhood(
  filtered: Pick<FilteredGraph, 'up' | 'down' | 'nodeIds'>,
  focus: FocusState,
  cap: number = PROGRESSIVE_THRESHOLD,
): { ids: Set<string>; truncated: boolean } {
  const ids = new Set<string>();
  if (!filtered.nodeIds.has(focus.nodeId)) return { ids, truncated: false };
  ids.add(focus.nodeId);
  let frontier = [focus.nodeId];
  let truncated = false;
  const hops = Math.max(0, Math.min(MAX_HOPS, Math.floor(focus.hops)));
  for (let depth = 0; depth < hops && frontier.length > 0 && !truncated; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      const neighbours: string[] = [];
      if (focus.direction !== 'up') neighbours.push(...(filtered.down.get(id) ?? []));
      if (focus.direction !== 'down') neighbours.push(...(filtered.up.get(id) ?? []));
      for (const n of neighbours) {
        if (ids.has(n)) continue;
        if (ids.size >= cap) {
          truncated = true;
          break;
        }
        ids.add(n);
        next.push(n);
      }
      if (truncated) break;
    }
    frontier = next;
  }
  return { ids, truncated };
}

function topDegreeNode(filtered: FilteredGraph, candidates: Iterable<string>): string | null {
  let best: string | null = null;
  let bestDegree = -1;
  for (const id of candidates) {
    const degree = (filtered.down.get(id)?.length ?? 0) + (filtered.up.get(id)?.length ?? 0);
    if (degree > bestDegree || (degree === bestDegree && best !== null && id < best)) {
      best = id;
      bestDegree = degree;
    }
  }
  return best;
}

function emptyCounts(): ViewCluster['statusCounts'] {
  return { ok: 0, partial: 0, failed: 0 };
}

function buildClusters(
  index: GraphIndex,
  filtered: FilteredGraph,
  shownIds: ReadonlySet<string> | null,
  isExpanded: (key: string) => boolean,
): { clusters: ViewCluster[]; membersByKey: Map<string, string[]> } {
  const totals = new Map<string, ViewCluster>();
  const membersByKey = new Map<string, string[]>();
  for (const id of filtered.nodeIds) {
    const node = index.nodeById.get(id);
    if (!node) continue;
    const key = clusterKeyOf(node);
    let cluster = totals.get(key);
    if (!cluster) {
      cluster = {
        id: clusterId(key),
        key,
        total: 0,
        shown: 0,
        expanded: false,
        statusCounts: emptyCounts(),
      };
      totals.set(key, cluster);
    }
    cluster.total++;
    if (node.parseStatus) cluster.statusCounts[node.parseStatus]++;
    const shown = shownIds === null || shownIds.has(id);
    if (shown) {
      cluster.shown++;
      const list = membersByKey.get(key);
      if (list) list.push(id);
      else membersByKey.set(key, [id]);
    }
  }
  const clusters: ViewCluster[] = [];
  for (const cluster of totals.values()) {
    if (shownIds !== null && cluster.shown === 0) continue;
    cluster.expanded = shownIds !== null ? true : isExpanded(cluster.key);
    clusters.push(cluster);
  }
  clusters.sort((a, b) => a.key.localeCompare(b.key));
  return { clusters, membersByKey };
}

function objectEdge(edge: LineageEdge): ViewEdge {
  return { id: edge.id, from: edge.from, to: edge.to, aggregated: false, kinds: [edge.kind], count: 1 };
}

/**
 * Turns the filtered graph into what is drawn: schema clusters (collapsed or expanded) with
 * real nodes inside the expanded ones, or an N-hop neighbourhood (focus mode, or automatically
 * above PROGRESSIVE_THRESHOLD visible nodes).
 */
export function computeView(index: GraphIndex, filtered: FilteredGraph, options: ViewOptions): ViewModel {
  const total = filtered.nodeIds.size;
  const expandedDefault = defaultExpanded(total);
  const isExpanded = (key: string): boolean => options.toggles.get(key) ?? expandedDefault;

  let expandedCount = 0;
  const memberIds = new Map<string, string[]>();
  for (const id of filtered.nodeIds) {
    const node = index.nodeById.get(id);
    if (!node) continue;
    const key = clusterKeyOf(node);
    const list = memberIds.get(key);
    if (list) list.push(id);
    else memberIds.set(key, [id]);
  }
  for (const [key, ids] of memberIds) if (isExpanded(key)) expandedCount += ids.length;

  let focus = options.focus && filtered.nodeIds.has(options.focus.nodeId) ? options.focus : null;
  let mode: ViewMode = focus ? 'focus' : 'clustered';
  if (!focus && expandedCount > PROGRESSIVE_THRESHOLD) {
    const expandedIds: string[] = [];
    for (const [key, ids] of memberIds) if (isExpanded(key)) expandedIds.push(...ids);
    const anchor =
      options.anchorId !== null && filtered.nodeIds.has(options.anchorId)
        ? options.anchorId
        : topDegreeNode(filtered, expandedIds);
    if (anchor !== null) {
      focus = { nodeId: anchor, hops: options.progressiveHops, direction: 'both' };
      mode = 'progressive';
    }
  }

  if (focus) {
    const { ids, truncated } = neighbourhood(filtered, focus);
    const { clusters } = buildClusters(index, filtered, ids, isExpanded);
    const objects: ViewObject[] = [];
    for (const id of [...ids].sort()) {
      const node = index.nodeById.get(id);
      if (node) objects.push({ id, node, clusterKey: clusterKeyOf(node) });
    }
    const edges = filtered.edges.filter((e) => ids.has(e.from) && ids.has(e.to)).map(objectEdge);
    return {
      mode,
      clusters,
      objects,
      edges,
      crossEdges: [],
      totalNodes: total,
      visibleObjectCount: objects.length,
      focus,
      truncated,
    };
  }

  const { clusters, membersByKey } = buildClusters(index, filtered, null, isExpanded);
  const expandedKeys = new Set(clusters.filter((c) => c.expanded).map((c) => c.key));
  const objects: ViewObject[] = [];
  for (const key of [...expandedKeys].sort()) {
    for (const id of [...(membersByKey.get(key) ?? [])].sort()) {
      const node = index.nodeById.get(id);
      if (node) objects.push({ id, node, clusterKey: key });
    }
  }

  const endpoint = (id: string): string | null => {
    const node = index.nodeById.get(id);
    if (!node) return null;
    const key = clusterKeyOf(node);
    return expandedKeys.has(key) ? id : clusterId(key);
  };

  const edges: ViewEdge[] = [];
  const crossEdges: ViewEdge[] = [];
  const aggregated = new Map<string, ViewEdge>();
  for (const edge of filtered.edges) {
    const from = endpoint(edge.from);
    const to = endpoint(edge.to);
    if (from === null || to === null || from === to) continue;
    if (!isClusterId(from) && !isClusterId(to)) {
      const fromNode = index.nodeById.get(edge.from);
      const toNode = index.nodeById.get(edge.to);
      if (!fromNode || !toNode) continue;
      const fromKey = clusterKeyOf(fromNode);
      const toKey = clusterKeyOf(toNode);
      if (fromKey === toKey) {
        edges.push(objectEdge(edge));
        continue;
      }
      // Cross-schema: one bundle per (cluster pair, kind); the individual edge is kept for reveal.
      crossEdges.push(objectEdge(edge));
      const bundleId = `bundle:${clusterId(fromKey)}->${clusterId(toKey)}:${edge.kind}`;
      const bundle = aggregated.get(bundleId);
      if (bundle) bundle.count++;
      else
        aggregated.set(bundleId, {
          id: bundleId,
          from: clusterId(fromKey),
          to: clusterId(toKey),
          aggregated: true,
          kinds: [edge.kind],
          count: 1,
        });
      continue;
    }
    const aggId = `agg:${from}->${to}`;
    const existing = aggregated.get(aggId);
    if (existing) {
      existing.count++;
      if (!existing.kinds.includes(edge.kind)) existing.kinds.push(edge.kind);
    } else {
      aggregated.set(aggId, { id: aggId, from, to, aggregated: true, kinds: [edge.kind], count: 1 });
    }
  }
  edges.push(...aggregated.values());

  return {
    mode,
    clusters,
    objects,
    edges,
    crossEdges,
    totalNodes: total,
    visibleObjectCount: objects.length,
    focus: null,
    truncated: false,
  };
}
