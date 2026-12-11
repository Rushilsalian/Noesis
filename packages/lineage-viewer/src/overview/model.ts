import type { LineageGraph, LineageNodeType, ParseStatus } from '@noesis/shared';
import { clusterKeyOf, clusterLabel } from '../model';

/** More filtered nodes than this and the viewer opens in the WebGL overview instead of React Flow. */
export const OVERVIEW_THRESHOLD = 2000;
/** The overview shows at most this many super-nodes; the smallest schemas are merged into one. */
export const MAX_OVERVIEW_CLUSTERS = 500;
/** Cluster to cluster edges handed to ELK (the heaviest ones). */
export const MAX_CLUSTER_EDGES = 3000;
/** Detail mode (React Flow) never draws more nodes than this. */
export const DETAIL_MAX_NODES = 1500;
/** Key of the merged cluster that collects the smallest schemas beyond MAX_OVERVIEW_CLUSTERS. */
export const OTHER_CLUSTER_KEY = '\u{e000}other';

export interface OverviewCluster {
  key: string;
  label: string;
  /** Nodes in the whole graph (filters do not change the layout). */
  count: number;
  /** Schema cluster keys (as in `clusterKeyOf`) merged into this super-node. */
  schemas: readonly string[];
  /** Indices into `graph.nodes`. */
  members: Int32Array;
  statusCounts: Record<ParseStatus, number>;
}

export interface OverviewModel {
  clusters: readonly OverviewCluster[];
  /** For each node index, the index of its cluster in `clusters`. */
  clusterOfNode: Int32Array;
  nodeIndexById: ReadonlyMap<string, number>;
}

export interface ClusterEdge {
  source: string;
  target: string;
  count: number;
}

const TYPE_ORDER: Record<LineageNodeType, number> = {
  table: 0,
  view: 1,
  procedure: 2,
  function: 3,
  script: 4,
  external: 5,
};

/**
 * Groups nodes by schema (the same keys as detail mode) and caps the number of groups: the
 * `max - 1` largest stay as they are, the rest are merged into one "(other schemas)" cluster.
 */
export function buildOverviewModel(graph: LineageGraph, max: number = MAX_OVERVIEW_CLUSTERS): OverviewModel {
  const limit = Math.max(1, Math.floor(max));
  const bySchema = new Map<string, number[]>();
  const nodeIndexById = new Map<string, number>();
  graph.nodes.forEach((node, i) => {
    nodeIndexById.set(node.id, i);
    const key = clusterKeyOf(node);
    const list = bySchema.get(key);
    if (list) list.push(i);
    else bySchema.set(key, [i]);
  });
  const groups = [...bySchema.entries()].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]),
  );
  const kept = groups.length > limit ? groups.slice(0, limit - 1) : groups;
  const merged = groups.length > limit ? groups.slice(limit - 1) : [];

  const make = (key: string, label: string, schemas: string[], indices: number[]): OverviewCluster => {
    const statusCounts: Record<ParseStatus, number> = { ok: 0, partial: 0, failed: 0 };
    for (const i of indices) {
      const status = graph.nodes[i]?.parseStatus;
      if (status) statusCounts[status]++;
    }
    indices.sort((a, b) => {
      const na = graph.nodes[a];
      const nb = graph.nodes[b];
      if (!na || !nb) return a - b;
      return TYPE_ORDER[na.type] - TYPE_ORDER[nb.type] || na.name.localeCompare(nb.name) || a - b;
    });
    return { key, label, count: indices.length, schemas, members: Int32Array.from(indices), statusCounts };
  };

  const clusters: OverviewCluster[] = kept.map(([key, indices]) => make(key, clusterLabel(key), [key], indices));
  if (merged.length > 0) {
    clusters.push(
      make(
        OTHER_CLUSTER_KEY,
        `(${merged.length} other schemas)`,
        merged.map(([key]) => key),
        merged.flatMap(([, indices]) => indices),
      ),
    );
  }
  const clusterOfNode = new Int32Array(graph.nodes.length);
  clusters.forEach((cluster, ci) => {
    for (const i of cluster.members) clusterOfNode[i] = ci;
  });
  return { clusters, clusterOfNode, nodeIndexById };
}

/** Edges between different super-nodes, merged per pair; the heaviest `max` pairs. */
export function buildClusterEdges(
  graph: LineageGraph,
  model: OverviewModel,
  max: number = MAX_CLUSTER_EDGES,
): ClusterEdge[] {
  const counts = new Map<number, number>();
  const n = model.clusters.length;
  for (const edge of graph.edges) {
    const a = model.nodeIndexById.get(edge.from);
    const b = model.nodeIndexById.get(edge.to);
    if (a === undefined || b === undefined) continue;
    const ca = model.clusterOfNode[a] ?? 0;
    const cb = model.clusterOfNode[b] ?? 0;
    if (ca === cb) continue;
    const pair = ca * n + cb;
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  const out: ClusterEdge[] = [];
  for (const [pair, count] of counts) {
    const source = model.clusters[Math.floor(pair / n)];
    const target = model.clusters[pair % n];
    if (source && target) out.push({ source: source.key, target: target.key, count });
  }
  out.sort((x, y) => y.count - x.count || x.source.localeCompare(y.source) || x.target.localeCompare(y.target));
  return out.slice(0, max);
}

/** World units per node radius: a cluster of n nodes is a disc of radius ~ NODE_SPACING * sqrt(n). */
export const NODE_SPACING = 7;
const MIN_CLUSTER_RADIUS = 28;
export const CLUSTER_PADDING = 36;

export function clusterRadius(count: number): number {
  return Math.max(MIN_CLUSTER_RADIUS, NODE_SPACING * Math.sqrt(Math.max(count, 1)));
}

/** Width and height of the square ELK reserves for a cluster. */
export function clusterBoxSide(count: number): number {
  return 2 * clusterRadius(count) + CLUSTER_PADDING;
}

export interface ClusterDisc {
  cx: number;
  cy: number;
  r: number;
}

/** Disc of each cluster from the ELK positions (top-left of its box), by cluster key. */
export function discsFromBoxes(
  clusters: readonly OverviewCluster[],
  positions: Readonly<Record<string, { x: number; y: number }>>,
): Map<string, ClusterDisc> {
  const discs = new Map<string, ClusterDisc>();
  for (const cluster of clusters) {
    const pos = positions[cluster.key] ?? { x: 0, y: 0 };
    const side = clusterBoxSide(cluster.count);
    discs.set(cluster.key, { cx: pos.x + side / 2, cy: pos.y + side / 2, r: clusterRadius(cluster.count) });
  }
  return discs;
}

const GOLDEN_ANGLE = 2.399963229728653;

/**
 * Deterministic starting positions in the unit disc (sunflower spiral). Members are ordered by type
 * and name, so types form rings. The overview is drawn from these straight away; ForceAtlas2 refines.
 */
export function seedPositions(count: number): Float32Array {
  const out = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const radius = Math.sqrt((i + 0.5) / count);
    const angle = i * GOLDEN_ANGLE;
    out[2 * i] = radius * Math.cos(angle);
    out[2 * i + 1] = radius * Math.sin(angle);
  }
  return out;
}

/** Maps a unit-disc position into a cluster's disc. */
export function toWorld(disc: ClusterDisc, lx: number, ly: number): { x: number; y: number } {
  return { x: disc.cx + lx * disc.r, y: disc.cy + ly * disc.r };
}

/** For each cluster, pairs of member-local indices for the edges inside it (input of ForceAtlas2). One pass over the edges. */
export function clusterEdgePairs(graph: LineageGraph, model: OverviewModel): Uint32Array[] {
  const localIndex = new Int32Array(graph.nodes.length);
  for (const cluster of model.clusters) cluster.members.forEach((nodeIndex, i) => (localIndex[nodeIndex] = i));
  const pairs: number[][] = model.clusters.map(() => []);
  for (const edge of graph.edges) {
    const a = model.nodeIndexById.get(edge.from);
    const b = model.nodeIndexById.get(edge.to);
    if (a === undefined || b === undefined) continue;
    const ca = model.clusterOfNode[a] ?? 0;
    if (ca !== model.clusterOfNode[b] || a === b) continue;
    pairs[ca]?.push(localIndex[a] ?? 0, localIndex[b] ?? 0);
  }
  return pairs.map((p) => Uint32Array.from(p));
}
