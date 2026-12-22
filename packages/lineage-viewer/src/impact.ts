import type { ColumnEdgeKind, ColumnLineageEdge, LineageGraph, LineageNode } from '@noesis/shared';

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

type Role = 'column' | 'parameter';

/** Column edges by endpoint and by node, built once per graph: a large graph has a million of them. */
interface ColumnIndex {
  down: ReadonlyMap<string, readonly ColumnLineageEdge[]>;
  up: ReadonlyMap<string, readonly ColumnLineageEdge[]>;
  /** Column and parameter names used by the edges of a node, in graph order. */
  names: ReadonlyMap<string, readonly string[]>;
  nodes: ReadonlyMap<string, LineageNode>;
}

const indexes = new WeakMap<LineageGraph, ColumnIndex>();

function columnIndex(graph: LineageGraph): ColumnIndex {
  const known = indexes.get(graph);
  if (known) return known;
  const down = new Map<string, ColumnLineageEdge[]>();
  const up = new Map<string, ColumnLineageEdge[]>();
  const names = new Map<string, Set<string>>();
  const push = (map: Map<string, ColumnLineageEdge[]>, key: string, edge: ColumnLineageEdge): void => {
    const list = map.get(key);
    if (list) list.push(edge);
    else map.set(key, [edge]);
  };
  const name = (nodeId: string, column: string): void => {
    const set = names.get(nodeId);
    if (set) set.add(column);
    else names.set(nodeId, new Set([column]));
  };
  for (const ce of graph.columnEdges ?? []) {
    push(down, edgeKey(ce.fromNode, ce.fromColumn, ce.fromRole ?? 'column'), ce);
    push(up, edgeKey(ce.toNode, ce.toColumn, ce.toRole ?? 'column'), ce);
    name(ce.fromNode, ce.fromColumn);
    name(ce.toNode, ce.toColumn);
  }
  const index: ColumnIndex = {
    down,
    up,
    names: new Map([...names].map(([id, set]) => [id, [...set]] as const)),
    nodes: new Map(graph.nodes.map((n) => [n.id, n] as const)),
  };
  indexes.set(graph, index);
  return index;
}

/** Collect all known column names for a node from schema columns and columnEdges (deduped case-insensitively). */
export function listImpactColumns(graph: LineageGraph, nodeId: string): string[] {
  const seen = new Map<string, string>();
  const { nodes, names } = columnIndex(graph);
  const columns = (nodes.get(nodeId)?.columns ?? []).map((c) => c.name);
  for (const column of [...columns, ...(names.get(nodeId) ?? [])]) {
    const low = column.toLowerCase();
    if (!seen.has(low)) seen.set(low, column);
  }
  return [...seen.values()];
}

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
  const index = columnIndex(graph);

  const hops: ColumnImpactHop[] = [];
  const directions: ('down' | 'up')[] = direction === 'both' ? ['down', 'up'] : [direction];

  for (const dir of directions) {
    const adj = index[dir];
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

    for (const cur of queue) {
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
