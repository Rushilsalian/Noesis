import type { LineageDiff, LineageGraph, LineageNode } from '@noesis/shared';

export type DiffNodeStatus = 'added' | 'removed' | 'changed' | 'unchanged';

export const DIFF_NODE_STATUSES: readonly DiffNodeStatus[] = ['added', 'removed', 'changed', 'unchanged'];

export interface DiffUnion {
  /** B's graph plus the nodes, edges and column edges that only A has. */
  graph: LineageGraph;
  status: ReadonlyMap<string, DiffNodeStatus>;
}

/**
 * The graph to draw for a diff: every node and edge of A or B (B's version wins), each node tagged with its status.
 * Rules are left out; the diff lists them separately.
 */
export function buildDiffUnion(a: LineageGraph, b: LineageGraph, diff: LineageDiff): DiffUnion {
  const removed = new Set(diff.nodes.removed);
  const added = new Set(diff.nodes.added);
  const changed = new Set(diff.nodes.changed.map((c) => c.id));
  const nodes: LineageNode[] = [...b.nodes, ...a.nodes.filter((n) => removed.has(n.id))];
  const status = new Map<string, DiffNodeStatus>();
  for (const n of nodes) {
    status.set(n.id, added.has(n.id) ? 'added' : removed.has(n.id) ? 'removed' : changed.has(n.id) ? 'changed' : 'unchanged');
  }
  const edgeIds = new Set(b.edges.map((e) => e.id));
  const edges = [...b.edges, ...a.edges.filter((e) => !edgeIds.has(e.id))];
  const colKey = (c: { fromNode: string; fromColumn: string; toNode: string; toColumn: string }): string =>
    JSON.stringify([c.fromNode, c.fromColumn, c.toNode, c.toColumn]);
  const colKeys = new Set((b.columnEdges ?? []).map(colKey));
  const columnEdges = [...(b.columnEdges ?? []), ...(a.columnEdges ?? []).filter((c) => !colKeys.has(colKey(c)))];
  const graph: LineageGraph = {
    schemaVersion: 1,
    meta: b.meta,
    nodes,
    edges,
    ...(columnEdges.length > 0 ? { columnEdges } : {}),
    rules: [],
  };
  return { graph, status };
}
