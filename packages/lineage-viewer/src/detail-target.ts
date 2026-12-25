import { MAX_HOPS, neighbourhood, type FocusDirection } from './clustering';
import type { FilteredGraph } from './filters';
import { clusterKeyOf, type GraphIndex } from './model';
import { DETAIL_MAX_NODES, OVERVIEW_THRESHOLD } from './overview/model';

/** What detail mode shows for a large graph: one super-node (schema group) or a neighbourhood. */
export type DetailTarget =
  | { kind: 'cluster'; key: string; label: string; schemas: readonly string[]; /** Only these objects: one part of a large schema. */ nodeIds?: ReadonlySet<string> }
  | { kind: 'neighbourhood'; nodeId: string; hops: number; direction: FocusDirection };

export type ViewKind = 'standard' | 'overview' | 'detail';

/**
 * Up to OVERVIEW_THRESHOLD filtered nodes the classic clustered React Flow view is used. Above it the
 * user sees the WebGL overview until they open a cluster or neighbourhood (detail).
 */
export function viewKindFor(filteredCount: number, target: DetailTarget | null): ViewKind {
  if (filteredCount <= OVERVIEW_THRESHOLD) return 'standard';
  return target === null ? 'overview' : 'detail';
}

export interface DetailSelection {
  ids: Set<string>;
  /** True when more nodes qualified than DETAIL_MAX_NODES. */
  truncated: boolean;
}

function degree(filtered: Pick<FilteredGraph, 'up' | 'down'>, id: string): number {
  return (filtered.down.get(id)?.length ?? 0) + (filtered.up.get(id)?.length ?? 0);
}

/**
 * Node ids to draw in detail mode, never more than `cap`. A cluster larger than the cap keeps its
 * best-connected nodes; a neighbourhood grows breadth first, so nearer nodes win.
 */
export function selectDetail(
  index: GraphIndex,
  filtered: FilteredGraph,
  target: DetailTarget,
  cap: number = DETAIL_MAX_NODES,
): DetailSelection {
  if (target.kind === 'neighbourhood') {
    return neighbourhood(
      filtered,
      { nodeId: target.nodeId, hops: Math.max(1, Math.min(MAX_HOPS, target.hops)), direction: target.direction },
      cap,
    );
  }
  const schemas = new Set(target.schemas);
  const members: string[] = [];
  for (const id of filtered.nodeIds) {
    if (target.nodeIds) {
      if (target.nodeIds.has(id)) members.push(id);
      continue;
    }
    const node = index.nodeById.get(id);
    if (node && schemas.has(clusterKeyOf(node))) members.push(id);
  }
  if (members.length <= cap) return { ids: new Set(members), truncated: false };
  members.sort((a, b) => degree(filtered, b) - degree(filtered, a) || (a < b ? -1 : 1));
  return { ids: new Set(members.slice(0, cap)), truncated: true };
}

/** The filtered graph reduced to `ids` (edges with both ends inside). */
export function restrictFiltered(filtered: FilteredGraph, ids: ReadonlySet<string>): FilteredGraph {
  const edges = filtered.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  const down = new Map<string, string[]>();
  const up = new Map<string, string[]>();
  for (const e of edges) {
    const d = down.get(e.from);
    if (d) d.push(e.to);
    else down.set(e.from, [e.to]);
    const u = up.get(e.to);
    if (u) u.push(e.from);
    else up.set(e.to, [e.from]);
  }
  return { nodeIds: ids, edges, down, up };
}

export const EMPTY_FILTERED: FilteredGraph = {
  nodeIds: new Set<string>(),
  edges: [],
  down: new Map(),
  up: new Map(),
};

/** Toggles that expand every schema present in `ids` (detail mode shows the objects, not boxes). */
export function expandAllToggles(index: GraphIndex, ids: ReadonlySet<string>): Map<string, boolean> {
  const toggles = new Map<string, boolean>();
  for (const id of ids) {
    const node = index.nodeById.get(id);
    if (node) toggles.set(clusterKeyOf(node), true);
  }
  return toggles;
}
