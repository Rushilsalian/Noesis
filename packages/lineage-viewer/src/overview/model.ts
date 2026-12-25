import type { LineageGraph, LineageNodeType, ParseStatus } from '@noesis/shared';
import { clusterKeyOf, clusterLabel } from '../model';
import { splitCluster } from './split';

/** More filtered nodes than this and the viewer opens in the WebGL overview instead of React Flow. */
export const OVERVIEW_THRESHOLD = 2000;
/** The overview shows at most this many super-nodes; the smallest schemas are merged into one. */
export const MAX_OVERVIEW_CLUSTERS = 500;
/** Cluster to cluster edges handed to ELK (the heaviest ones). */
export const MAX_CLUSTER_EDGES = 3000;
/** Detail mode (React Flow) never draws more nodes than this. */
export const DETAIL_MAX_NODES = 1500;
/** A schema with more objects than detail mode can draw is split into parts of at most this many. */
export const MAX_PART_NODES = 1000;
/** Key of the merged cluster that collects the smallest schemas beyond MAX_OVERVIEW_CLUSTERS. */
export const OTHER_CLUSTER_KEY = '\u{e000}other';

export interface OverviewCluster {
  key: string;
  label: string;
  /** Nodes in the whole graph (filters do not change the layout). */
  count: number;
  /** Schema cluster keys (as in `clusterKeyOf`) merged into this super-node. */
  schemas: readonly string[];
  /** Set on a part of a schema that was too large to open at once. */
  part?: { schema: string; number: number; of: number };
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
  trigger: 4,
  script: 5,
  external: 6,
};

/**
 * Groups nodes by schema (the same keys as detail mode) and caps the number of groups: the
 * `max - 1` largest stay as they are, the rest are merged into one "(other schemas)" cluster.
 * A schema over DETAIL_MAX_NODES is shown as several connected parts, so all of it can be opened.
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

  const splittable = kept.filter(([, indices]) => indices.length > DETAIL_MAX_NODES);
  const degree = splittable.length > 0 ? nodeDegrees(graph, nodeIndexById) : new Uint32Array(0);
  const inner = innerEdges(graph, nodeIndexById, splittable);
  let budget = limit - kept.length - (merged.length > 0 ? 1 : 0);

  const clusters: OverviewCluster[] = kept.flatMap(([key, indices], i) => {
    const whole = (): OverviewCluster[] => [make(key, clusterLabel(key), [key], indices)];
    const edges = inner[i];
    if (!edges) return whole();
    const parts = splitCluster(indices.length, edges, MAX_PART_NODES);
    if (parts.length - 1 > budget) return whole();
    budget -= parts.length - 1;
    return parts.map((local, p): OverviewCluster => {
      const members = Array.from(local, (at) => indices[at] ?? 0);
      const hub = members.reduce((best, at) => ((degree[at] ?? 0) > (degree[best] ?? 0) ? at : best));
      return {
        ...make(`${key}\u{e000}${p}`, `${clusterLabel(key)}: ${graph.nodes[hub]?.name ?? p + 1}`, [key], members),
        part: { schema: clusterLabel(key), number: p + 1, of: parts.length },
      };
    });
  });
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

function nodeDegrees(graph: LineageGraph, nodeIndexById: ReadonlyMap<string, number>): Uint32Array {
  const out = new Uint32Array(graph.nodes.length);
  for (const edge of graph.edges) {
    for (const end of [nodeIndexById.get(edge.from), nodeIndexById.get(edge.to)]) if (end !== undefined) out[end]!++;
  }
  return out;
}

/** For each group, the edges with both ends in it as pairs of positions in the group. */
function innerEdges(
  graph: LineageGraph,
  nodeIndexById: ReadonlyMap<string, number>,
  groups: readonly (readonly [string, readonly number[]])[],
): Uint32Array[] {
  if (groups.length === 0) return [];
  const groupOf = new Int32Array(graph.nodes.length).fill(-1);
  const position = new Int32Array(graph.nodes.length);
  groups.forEach(([, indices], g) => {
    indices.forEach((node, at) => {
      groupOf[node] = g;
      position[node] = at;
    });
  });
  const pairs: number[][] = groups.map(() => []);
  for (const edge of graph.edges) {
    const a = nodeIndexById.get(edge.from);
    const b = nodeIndexById.get(edge.to);
    if (a === undefined || b === undefined || a === b) continue;
    const g = groupOf[a]!;
    if (g !== -1 && g === groupOf[b]) pairs[g]!.push(position[a]!, position[b]!);
  }
  return pairs.map((p) => Uint32Array.from(p));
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
