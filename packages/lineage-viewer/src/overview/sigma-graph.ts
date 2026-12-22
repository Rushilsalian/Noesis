import Graph from 'graphology';
import type { LineageEdge, LineageNodeType } from '@noesis/shared';
import type { GraphIndex } from '../model';
import { nodeSize } from './lod';
import { toWorld, type ClusterDisc, type OverviewModel } from './model';
import { mixRgb, type OverviewPalette } from './palette';

export interface OverviewNodeAttributes {
  x: number;
  y: number;
  size: number;
  color: string;
  label: string;
  hidden: boolean;
  objectType: LineageNodeType;
  [key: string]: unknown;
}

export interface OverviewEdgeAttributes {
  size: number;
  [key: string]: unknown;
}

export type OverviewSigmaGraph = Graph<OverviewNodeAttributes, OverviewEdgeAttributes>;

export const EDGE_OPACITY = 0.35;

export function edgeColor(palette: OverviewPalette): string {
  return mixRgb(palette.edge, palette.surface, EDGE_OPACITY);
}

/** The graphology graph sigma draws: every node at its world position, every edge. */
export function buildSigmaGraph(
  index: GraphIndex,
  model: OverviewModel,
  discs: ReadonlyMap<string, ClusterDisc>,
  local: Float32Array,
  palette: OverviewPalette,
  visible: ReadonlySet<string>,
): OverviewSigmaGraph {
  const graph: OverviewSigmaGraph = new Graph({ multi: true, type: 'directed' });
  const nodes = index.graph.nodes;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node) continue;
    const cluster = model.clusters[model.clusterOfNode[i] ?? 0];
    const disc = (cluster && discs.get(cluster.key)) ?? { cx: 0, cy: 0, r: 1 };
    const { x, y } = toWorld(disc, local[2 * i] ?? 0, local[2 * i + 1] ?? 0);
    const degree = (index.outEdges.get(node.id)?.length ?? 0) + (index.inEdges.get(node.id)?.length ?? 0);
    graph.addNode(node.id, {
      x,
      y,
      size: nodeSize(degree),
      color: palette.types[node.type],
      label: node.name,
      hidden: !visible.has(node.id),
      objectType: node.type,
    });
  }
  // Edges are added on demand (addIncidentEdges / showEdgesOf): at overview zoom they are not drawn,
  // and 60,000 of them would double the cost of opening the graph.
  return graph;
}

function addEdge(graph: OverviewSigmaGraph, edge: LineageEdge): void {
  if (graph.hasEdge(edge.id) || !graph.hasNode(edge.from) || !graph.hasNode(edge.to)) return;
  graph.addEdgeWithKey(edge.id, edge.from, edge.to, { size: 0.5 });
}

/** Adds the edges touching one node (selection). */
export function addIncidentEdges(graph: OverviewSigmaGraph, index: GraphIndex, nodeId: string): void {
  for (const edge of index.outEdges.get(nodeId) ?? []) addEdge(graph, edge);
  for (const edge of index.inEdges.get(nodeId) ?? []) addEdge(graph, edge);
}

/** The most edges drawn at once. */
export const MAX_DRAWN_EDGES = 20_000;

/**
 * Draws the edges of the given objects (the ones on screen) and no others: lines that only pass
 * through the view hide the ones that matter, and a large graph has too many to load.
 */
export function showEdgesOf(graph: OverviewSigmaGraph, index: GraphIndex, ids: Iterable<string>): void {
  graph.clearEdges();
  for (const id of ids) {
    if (graph.size >= MAX_DRAWN_EDGES) return;
    addIncidentEdges(graph, index, id);
  }
}

/** Moves the nodes of one cluster to their (refined) positions. */
export function applyClusterPositions(
  graph: OverviewSigmaGraph,
  index: GraphIndex,
  model: OverviewModel,
  clusterIndex: number,
  disc: ClusterDisc,
  local: Float32Array,
): void {
  const cluster = model.clusters[clusterIndex];
  if (!cluster) return;
  for (const nodeIndex of cluster.members) {
    const id = index.graph.nodes[nodeIndex]?.id;
    if (id === undefined || !graph.hasNode(id)) continue;
    const { x, y } = toWorld(disc, local[2 * nodeIndex] ?? 0, local[2 * nodeIndex + 1] ?? 0);
    graph.mergeNodeAttributes(id, { x, y });
  }
}

/** Recolours nodes and returns the new edge colour (theme change). */
export function applyPalette(graph: OverviewSigmaGraph, palette: OverviewPalette): void {
  graph.updateEachNodeAttributes((_id, attr) => ({ ...attr, color: palette.types[attr.objectType] }));
}
