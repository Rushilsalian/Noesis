import type { LineageEdge, LineageNode } from './types';

export interface GraphIndex {
  readonly nodes: ReadonlyMap<string, LineageNode>;
  readonly out: ReadonlyMap<string, readonly LineageEdge[]>;
  readonly in: ReadonlyMap<string, readonly LineageEdge[]>;
}

export function indexGraph(nodes: readonly LineageNode[], edges: readonly LineageEdge[]): GraphIndex {
  const nodeMap = new Map(nodes.map((n) => [n.id, n] as const));
  const out = new Map<string, LineageEdge[]>();
  const inc = new Map<string, LineageEdge[]>();
  for (const n of nodes) {
    out.set(n.id, []);
    inc.set(n.id, []);
  }
  for (const e of edges) {
    out.get(e.from)?.push(e);
    inc.get(e.to)?.push(e);
  }
  return { nodes: nodeMap, out, in: inc };
}

function walk(index: GraphIndex, start: string, direction: 'down' | 'up'): Map<string, string> {
  // Breadth-first; value is the node we reached it from (for "why" paths).
  const via = new Map<string, string>();
  const queue = [start];
  const seen = new Set([start]);
  while (queue.length > 0) {
    const current = queue.shift() as string;
    const edges = direction === 'down' ? index.out.get(current) : index.in.get(current);
    for (const e of edges ?? []) {
      // Impact and trace follow data and call flow; foreign keys are drawn for context only.
      if (e.kind === 'fk') continue;
      const next = direction === 'down' ? e.to : e.from;
      if (seen.has(next)) continue;
      seen.add(next);
      via.set(next, current);
      queue.push(next);
    }
  }
  return via;
}

/** Everything that depends on `id`, directly or transitively (excludes `id`). */
export function downstream(index: GraphIndex, id: string): Set<string> {
  return new Set(walk(index, id, 'down').keys());
}

/** Everything `id` depends on, directly or transitively (excludes `id`). */
export function upstream(index: GraphIndex, id: string): Set<string> {
  return new Set(walk(index, id, 'up').keys());
}

/** Shortest dependency path from `from` to `to` (inclusive), or [] when unreachable. */
export function pathBetween(index: GraphIndex, from: string, to: string): string[] {
  const via = walk(index, from, 'down');
  if (!via.has(to)) return [];
  const path = [to];
  let cursor = to;
  while (cursor !== from) {
    cursor = via.get(cursor) as string;
    path.unshift(cursor);
  }
  return path;
}

/** Modules lineage cannot fully see: parse status partial or failed. */
export function blindspots(nodes: readonly LineageNode[]): Set<string> {
  return new Set(nodes.filter((n) => n.parseStatus === 'partial' || n.parseStatus === 'failed').map((n) => n.id));
}

/** Tables nothing depends on: candidates to archive before a migration. */
export function orphans(index: GraphIndex): Set<string> {
  const result = new Set<string>();
  for (const [id, node] of index.nodes) {
    if (node.kind === 'table' && (index.out.get(id)?.length ?? 0) === 0) result.add(id);
  }
  return result;
}

export interface LaidOutNode {
  readonly node: LineageNode;
  readonly layer: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
}

export const NODE_W = 196;
export const NODE_H = 46;
/** Space above and below the board. */
export const PAD = 24;

/** Wide: one row per layer. Compact: at most two nodes per row, so text stays readable on a phone. */
const WIDE = { nodeW: NODE_W, colGap: 22, layerGap: 58, padX: 24, perRow: Infinity } as const;
const COMPACT = { nodeW: 164, colGap: 10, layerGap: 34, padX: 10, perRow: 2 } as const;

export interface GraphLayout {
  readonly nodes: LaidOutNode[];
  readonly width: number;
  readonly height: number;
  readonly nodeW: number;
  readonly colGap: number;
  readonly padX: number;
}

/**
 * Layered top-to-bottom layout: layer = longest dependency path from a source. Rows within a layer
 * are ordered by the average position of their upstream neighbours to reduce crossings.
 */
export function layoutGraph(index: GraphIndex, compact = false): GraphLayout {
  const { nodeW, colGap, layerGap, padX, perRow } = compact ? COMPACT : WIDE;
  const layer = new Map<string, number>();
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    const known = layer.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 0; // defensive: datasets are DAGs, tests enforce it
    visiting.add(id);
    let d = 0;
    for (const e of index.in.get(id) ?? []) d = Math.max(d, depth(e.from) + 1);
    visiting.delete(id);
    layer.set(id, d);
    return d;
  };
  for (const id of index.nodes.keys()) depth(id);

  const columns: string[][] = [];
  for (const [id, l] of layer) (columns[l] ??= []).push(id);
  const rowOf = new Map<string, number>();
  columns.forEach((col, l) => {
    if (l > 0) {
      const score = (id: string): number => {
        const ups = (index.in.get(id) ?? []).map((e) => rowOf.get(e.from) ?? 0);
        return ups.length ? ups.reduce((a, b) => a + b, 0) / ups.length : 0;
      };
      col.sort((a, b) => score(a) - score(b));
    }
    col.forEach((id, r) => rowOf.set(id, r));
  });

  const lines = columns.flatMap((col, l) =>
    Array.from({ length: Math.ceil(col.length / Math.min(perRow, col.length)) }, (_, i) => ({
      layer: l,
      ids: perRow === Infinity ? col : col.slice(i * perRow, (i + 1) * perRow),
    })),
  );
  const maxCols = Math.max(...lines.map((line) => line.ids.length));
  const laid: LaidOutNode[] = [];
  lines.forEach((line, lineIndex) => {
    const offset = ((maxCols - line.ids.length) * (nodeW + colGap)) / 2;
    line.ids.forEach((id, c) => {
      laid.push({
        node: index.nodes.get(id) as LineageNode,
        layer: line.layer,
        row: rowOf.get(id) as number,
        x: padX + offset + c * (nodeW + colGap),
        y: PAD + lineIndex * (NODE_H + layerGap),
      });
    });
  });
  return {
    nodes: laid,
    width: padX * 2 + maxCols * nodeW + (maxCols - 1) * colGap,
    height: PAD * 2 + lines.length * NODE_H + (lines.length - 1) * layerGap,
    nodeW,
    colGap,
    padX,
  };
}
