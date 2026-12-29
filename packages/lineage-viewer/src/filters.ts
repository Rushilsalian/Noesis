import type { LineageEdge, LineageEdgeKind, LineageNodeType, ParseStatus } from '@noesis/shared';
import { clusterKeyOf, type GraphIndex } from './model';

export const ALL_NODE_TYPES: readonly LineageNodeType[] = ['table', 'view', 'procedure', 'function', 'trigger', 'script', 'external'];
export const ALL_EDGE_KINDS: readonly LineageEdgeKind[] = ['reads', 'writes', 'calls', 'fk', 'references', 'fires'];
export const ALL_PARSE_STATUSES: readonly ParseStatus[] = ['ok', 'partial', 'failed'];

/** Each set lists what is shown (checked). Default = everything. */
export interface Filters {
  nodeTypes: ReadonlySet<LineageNodeType>;
  edgeKinds: ReadonlySet<LineageEdgeKind>;
  /** Applies to views, procedures and functions only; tables/externals have no status. */
  parseStatuses: ReadonlySet<ParseStatus>;
  /** Cluster keys (schema names, plus the external cluster). */
  schemas: ReadonlySet<string>;
}

export interface FilteredGraph {
  nodeIds: ReadonlySet<string>;
  edges: readonly LineageEdge[];
  /** Neighbour ids following edge direction (from -> to). */
  down: ReadonlyMap<string, readonly string[]>;
  /** Neighbour ids against edge direction (to -> from). */
  up: ReadonlyMap<string, readonly string[]>;
}

export function createDefaultFilters(index: GraphIndex): Filters {
  return {
    nodeTypes: new Set(ALL_NODE_TYPES),
    edgeKinds: new Set(ALL_EDGE_KINDS),
    parseStatuses: new Set(ALL_PARSE_STATUSES),
    schemas: new Set(index.schemas),
  };
}

export function activeFilterCount(index: GraphIndex, filters: Filters): number {
  let n = 0;
  if (filters.nodeTypes.size !== ALL_NODE_TYPES.length) n++;
  if (filters.edgeKinds.size !== ALL_EDGE_KINDS.length) n++;
  if (filters.parseStatuses.size !== ALL_PARSE_STATUSES.length) n++;
  if (filters.schemas.size !== index.schemas.length) n++;
  return n;
}

export function toggleInSet<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function pushNeighbour(map: Map<string, string[]>, key: string, value: string): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

export function applyFilters(index: GraphIndex, filters: Filters): FilteredGraph {
  const nodeIds = new Set<string>();
  for (const node of index.graph.nodes) {
    if (!filters.nodeTypes.has(node.type)) continue;
    if (!filters.schemas.has(clusterKeyOf(node))) continue;
    if (node.parseStatus !== undefined && !filters.parseStatuses.has(node.parseStatus)) continue;
    nodeIds.add(node.id);
  }
  const edges: LineageEdge[] = [];
  const down = new Map<string, string[]>();
  const up = new Map<string, string[]>();
  for (const edge of index.graph.edges) {
    if (!filters.edgeKinds.has(edge.kind)) continue;
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) continue;
    edges.push(edge);
    pushNeighbour(down, edge.from, edge.to);
    pushNeighbour(up, edge.to, edge.from);
  }
  return { nodeIds, edges, down, up };
}
