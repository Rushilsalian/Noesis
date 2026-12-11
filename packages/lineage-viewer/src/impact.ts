import type { ColumnEdgeKind, ColumnLineageEdge, LineageGraph } from '@noesis/shared';

export type ColumnImpactDirection = 'down' | 'up' | 'both';

export interface ColumnImpactHop {
  depth: number;
  fromNode: string;
  fromColumn: string;
  toNode: string;
  toColumn: string;
  kind: ColumnEdgeKind;
  expression?: string;
  direction: 'down' | 'up';
  /** `<nodeId>:<@var>` hops the value passed through, in order (variables and call parameters). */
  via?: readonly string[];
  fromRole?: 'column' | 'parameter';
  toRole?: 'column' | 'parameter';
}

export interface ColumnImpactResult {
  nodeId: string;
  column: string;
  direction: ColumnImpactDirection;
  affectedNodeIds: ReadonlySet<string>;
  affectedColumnsByNode: ReadonlyMap<string, ReadonlySet<string>>;
  hops: readonly ColumnImpactHop[];
  summary: {
    nodesCount: number;
    columnsCount: number;
    directCount: number;
    transformCount: number;
    aggregateCount: number;
  };
}

/** Collect all known column names for a node from schema columns and columnEdges (deduped case-insensitively). */
export function listImpactColumns(graph: LineageGraph, nodeId: string): string[] {
  const seen = new Map<string, string>();
  const node = graph.nodes.find((n) => n.id === nodeId);
  for (const col of node?.columns ?? []) {
    const low = col.name.toLowerCase();
    if (!seen.has(low)) seen.set(low, col.name);
  }
  for (const ce of graph.columnEdges ?? []) {
    if (ce.fromNode === nodeId) {
      const low = ce.fromColumn.toLowerCase();
      if (!seen.has(low)) seen.set(low, ce.fromColumn);
    }
    if (ce.toNode === nodeId) {
      const low = ce.toColumn.toLowerCase();
      if (!seen.has(low)) seen.set(low, ce.toColumn);
    }
  }
  return [...seen.values()];
}

type Role = 'column' | 'parameter';

/** A parameter and a column may share a name, so the role is part of the endpoint key. */
function edgeKey(nodeId: string, col: string, role: Role = 'column'): string {
  return `${nodeId}::${role}::${col.toLowerCase()}`;
}

/**
 * Trace transitive column lineage from a starting (nodeId, column) across `graph.columnEdges`.
 * Supports downstream ("What breaks if I change this column?"), upstream ("Where does this come from?"), or both.
 */
export function traceColumnImpact(
  graph: LineageGraph,
  options: {
    nodeId: string;
    column: string;
    direction?: ColumnImpactDirection;
    maxDepth?: number;
  },
): ColumnImpactResult {
  const direction = options.direction ?? 'down';
  const maxDepth = options.maxDepth ?? 16;
  const columnEdges = graph.columnEdges ?? [];

  const downAdj = new Map<string, ColumnLineageEdge[]>();
  const upAdj = new Map<string, ColumnLineageEdge[]>();

  for (const ce of columnEdges) {
    const fk = edgeKey(ce.fromNode, ce.fromColumn, ce.fromRole ?? 'column');
    const dk = edgeKey(ce.toNode, ce.toColumn, ce.toRole ?? 'column');
    const dList = downAdj.get(fk);
    if (dList) dList.push(ce);
    else downAdj.set(fk, [ce]);
    const uList = upAdj.get(dk);
    if (uList) uList.push(ce);
    else upAdj.set(dk, [ce]);
  }

  const hops: ColumnImpactHop[] = [];
  const directions: ('down' | 'up')[] = direction === 'both' ? ['down', 'up'] : [direction];

  for (const dir of directions) {
    const adj = dir === 'down' ? downAdj : upAdj;
    // The start column may be a parameter (`@id`) as well as a column.
    const roles: Role[] = (['column', 'parameter'] as const).filter((r) =>
      adj.has(edgeKey(options.nodeId, options.column, r)),
    );
    const startRoles: Role[] = roles.length > 0 ? roles : ['column'];
    const visited = new Set<string>(
      startRoles.map((r) => edgeKey(options.nodeId, options.column, r)),
    );
    const queue: Array<{ nodeId: string; col: string; role: Role; depth: number }> = startRoles.map(
      (role) => ({ nodeId: options.nodeId, col: options.column, role, depth: 0 }),
    );

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur.depth >= maxDepth) continue;
      const list = adj.get(edgeKey(cur.nodeId, cur.col, cur.role)) ?? [];
      for (const ce of list) {
        const nextNode = dir === 'down' ? ce.toNode : ce.fromNode;
        const nextCol = dir === 'down' ? ce.toColumn : ce.fromColumn;
        const srcCol = dir === 'down' ? ce.fromColumn : ce.toColumn;
        const nextRole: Role = (dir === 'down' ? ce.toRole : ce.fromRole) ?? 'column';
        const srcRole: Role = (dir === 'down' ? ce.fromRole : ce.toRole) ?? 'column';
        hops.push({
          depth: cur.depth + 1,
          fromNode: cur.nodeId,
          fromColumn: srcCol,
          toNode: nextNode,
          toColumn: nextCol,
          kind: ce.kind,
          ...(ce.expression ? { expression: ce.expression } : {}),
          direction: dir,
          ...(ce.via && ce.via.length > 0 ? { via: ce.via } : {}),
          ...(srcRole === 'parameter' ? { fromRole: srcRole } : {}),
          ...(nextRole === 'parameter' ? { toRole: nextRole } : {}),
        });
        const vk = edgeKey(nextNode, nextCol, nextRole);
        if (!visited.has(vk)) {
          visited.add(vk);
          queue.push({ nodeId: nextNode, col: nextCol, role: nextRole, depth: cur.depth + 1 });
        }
      }
    }
  }

  hops.sort(
    (a, b) =>
      a.direction.localeCompare(b.direction) ||
      a.depth - b.depth ||
      a.toNode.localeCompare(b.toNode) ||
      a.toColumn.localeCompare(b.toColumn),
  );

  const affectedNodeIds = new Set<string>();
  const affectedColumnsByNode = new Map<string, Set<string>>();
  let directCount = 0;
  let transformCount = 0;
  let aggregateCount = 0;

  for (const hop of hops) {
    affectedNodeIds.add(hop.toNode);
    let cols = affectedColumnsByNode.get(hop.toNode);
    if (!cols) {
      cols = new Set<string>();
      affectedColumnsByNode.set(hop.toNode, cols);
    }
    cols.add(hop.toColumn);
    if (hop.kind === 'direct') directCount += 1;
    else if (hop.kind === 'transform') transformCount += 1;
    else aggregateCount += 1;
  }

  return {
    nodeId: options.nodeId,
    column: options.column,
    direction,
    affectedNodeIds,
    affectedColumnsByNode,
    hops,
    summary: {
      nodesCount: affectedNodeIds.size,
      columnsCount: [...affectedColumnsByNode.values()].reduce((acc, s) => acc + s.size, 0),
      directCount,
      transformCount,
      aggregateCount,
    },
  };
}
