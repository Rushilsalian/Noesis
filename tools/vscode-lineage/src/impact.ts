import type { LineageEdge, LineageGraph } from '@noesis/shared';
// Pure module of the viewer, reused as is. It only imports types, so it bundles without React.
import {
  listImpactColumns,
  traceColumnImpact,
  type ColumnImpactDirection,
  type ColumnImpactResult,
} from '../../../packages/lineage-viewer/src/impact';
import type { GraphIndex } from './graph';

export type Direction = 'down' | 'up';

export interface Neighbour {
  id: string;
  edge: LineageEdge;
}

/** Direct neighbours: `down` follows the edge direction (what depends on this), `up` goes against it (what this depends on). */
export function neighbours(index: GraphIndex, id: string, direction: Direction): Neighbour[] {
  const edges = (direction === 'down' ? index.down : index.up).get(id) ?? [];
  const seen = new Set<string>();
  const out: Neighbour[] = [];
  for (const edge of edges) {
    const other = direction === 'down' ? edge.to : edge.from;
    if (seen.has(other)) continue;
    seen.add(other);
    out.push({ id: other, edge });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** Every node reachable within `maxDepth` hops, with its shortest distance. The start node is not included. */
export function reachable(index: GraphIndex, start: string, direction: Direction, maxDepth: number): Map<string, number> {
  const depths = new Map<string, number>();
  const seen = new Set<string>([start]);
  let frontier = [start];
  for (let depth = 1; depth <= maxDepth && frontier.length > 0; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const n of neighbours(index, id, direction)) {
        if (seen.has(n.id)) continue;
        seen.add(n.id);
        depths.set(n.id, depth);
        next.push(n.id);
      }
    }
    frontier = next;
  }
  return depths;
}

export interface NodeSummary {
  id: string;
  /** Nodes that read this object (edges `reads` leaving it). */
  readers: string[];
  /** Nodes that write this object (edges `writes` arriving at it). */
  writers: string[];
  /** Objects this module reads (edges `reads` arriving at it). */
  reads: string[];
  /** Objects this module writes (edges `writes` leaving it). */
  writes: string[];
  downstream: number;
  upstream: number;
}

function ids(edges: readonly LineageEdge[] | undefined, kind: string, side: 'from' | 'to'): string[] {
  return [...new Set((edges ?? []).filter((e) => e.kind === kind).map((e) => e[side]))].sort();
}

export function summarise(index: GraphIndex, id: string, maxDepth: number): NodeSummary {
  return {
    id,
    readers: ids(index.down.get(id), 'reads', 'to'),
    writers: ids(index.up.get(id), 'writes', 'from'),
    reads: ids(index.up.get(id), 'reads', 'from'),
    writes: ids(index.down.get(id), 'writes', 'to'),
    downstream: reachable(index, id, 'down', maxDepth).size,
    upstream: reachable(index, id, 'up', maxDepth).size,
  };
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const MODULE_TYPES: ReadonlySet<string> = new Set(['view', 'procedure', 'function', 'trigger']);

/** CodeLens and status-bar text. Tables show readers and writers; modules show what they read and write. */
export function summaryText(type: string, s: NodeSummary): string {
  const middle = MODULE_TYPES.has(type)
    ? `reads ${s.reads.length} · writes ${s.writes.length}`
    : `${plural(s.readers.length, 'reader', 'readers')} · ${plural(s.writers.length, 'writer', 'writers')}`;
  return `${middle} · impacts ${s.downstream}`;
}

/** Column impact for one column of a node, reusing the viewer's tracer. */
export function columnImpact(
  graph: LineageGraph,
  nodeId: string,
  column: string,
  direction: ColumnImpactDirection,
  maxDepth: number,
): ColumnImpactResult {
  return traceColumnImpact(graph, { nodeId, column, direction, maxDepth });
}

export function columnsOf(graph: LineageGraph, nodeId: string): string[] {
  return listImpactColumns(graph, nodeId).sort((a, b) => a.localeCompare(b));
}

export type { ColumnImpactDirection, ColumnImpactResult };
