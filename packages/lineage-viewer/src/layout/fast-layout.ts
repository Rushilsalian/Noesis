import type { LayoutRequest, LayoutResult } from './types';

/** Views with more nodes than this use the fast layout instead of ELK (ELK takes seconds from ~500 nodes). */
export const FAST_LAYOUT_ABOVE = 300;
/** Wall-clock cap for the crossing-reduction sweeps. */
export const SWEEP_BUDGET_MS = 150;
const MAX_SWEEPS = 8;
const GAP_X = 70;
const GAP_Y = 20;
const ASPECT = 1.6;

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/**
 * Layered layout in O(n + e) plus a few barycentre sweeps: cycles are broken by dropping DFS back
 * edges, nodes get their longest-path layer, each layer is ordered by barycentre sweeps (time capped),
 * and layers are placed left to right. A tall layer is split into side-by-side columns so the result
 * stays roughly 1.6:1. Deterministic for a given request.
 */
export function fastLayout(request: LayoutRequest, budgetMs: number = SWEEP_BUDGET_MS): LayoutResult {
  const n = request.nodes.length;
  if (n === 0) return { positions: {}, width: 0, height: 0 };
  const indexOf = new Map<string, number>();
  request.nodes.forEach((node, i) => indexOf.set(node.id, i));

  const out: number[][] = Array.from({ length: n }, () => []);
  const seen = new Set<number>();
  for (const e of request.edges) {
    const a = indexOf.get(e.source);
    const b = indexOf.get(e.target);
    if (a === undefined || b === undefined || a === b) continue;
    const key = a * n + b;
    if (seen.has(key)) continue;
    seen.add(key);
    out[a]?.push(b);
  }

  // Cycle breaking: iterative DFS, edges into a node still on the stack are dropped.
  const state = new Uint8Array(n); // 0 new, 1 on stack, 2 done
  const dag: number[][] = Array.from({ length: n }, () => []);
  const order = request.nodes.map((_, i) => i).sort((a, b) => (request.nodes[a]?.id ?? '').localeCompare(request.nodes[b]?.id ?? ''));
  for (const root of order) {
    if (state[root] !== 0) continue;
    const stack: [number, number][] = [[root, 0]];
    state[root] = 1;
    while (stack.length > 0) {
      const top = stack[stack.length - 1] as [number, number];
      const [v, i] = top;
      const next = out[v]?.[i];
      if (next === undefined) {
        state[v] = 2;
        stack.pop();
        continue;
      }
      top[1]++;
      if (state[next] === 1) continue; // back edge
      dag[v]?.push(next);
      if (state[next] === 0) {
        state[next] = 1;
        stack.push([next, 0]);
      }
    }
  }

  // Longest-path layering (Kahn).
  const indeg = new Int32Array(n);
  const preds: number[][] = Array.from({ length: n }, () => []);
  dag.forEach((targets, a) =>
    targets.forEach((b) => {
      indeg[b] = (indeg[b] ?? 0) + 1;
      preds[b]?.push(a);
    }),
  );
  const layerOf = new Int32Array(n);
  const queue: number[] = order.filter((v) => indeg[v] === 0);
  for (let head = 0; head < queue.length; head++) {
    const v = queue[head] as number;
    for (const w of dag[v] ?? []) {
      layerOf[w] = Math.max(layerOf[w] ?? 0, (layerOf[v] ?? 0) + 1);
      indeg[w] = (indeg[w] ?? 0) - 1;
      if (indeg[w] === 0) queue.push(w);
    }
  }
  let layerCount = 0;
  for (let v = 0; v < n; v++) layerCount = Math.max(layerCount, (layerOf[v] ?? 0) + 1);
  const layers: number[][] = Array.from({ length: layerCount }, () => []);
  for (const v of order) layers[layerOf[v] ?? 0]?.push(v);

  // Barycentre sweeps, alternating direction, until the time budget is used.
  const succ = dag;
  const pos = new Float64Array(n); // normalised position within the layer, 0..1
  const refresh = (layer: number[]): void => layer.forEach((v, i) => (pos[v] = (i + 0.5) / layer.length));
  layers.forEach(refresh);
  const start = now();
  const sweep = (layerIdx: number, neighbours: number[][]): void => {
    const layer = layers[layerIdx];
    if (!layer || layer.length < 2) return;
    const keyed = layer.map((v, i) => {
      const ns = neighbours[v] ?? [];
      let sum = 0;
      for (const w of ns) sum += pos[w] ?? 0;
      return { v, key: ns.length > 0 ? sum / ns.length : (pos[v] ?? 0), i };
    });
    keyed.sort((a, b) => a.key - b.key || a.i - b.i);
    keyed.forEach((k, i) => (layer[i] = k.v));
    refresh(layer);
  };
  for (let s = 0; s < MAX_SWEEPS && now() - start < budgetMs; s++) {
    if (s % 2 === 0) for (let l = 1; l < layerCount; l++) sweep(l, preds);
    else for (let l = layerCount - 2; l >= 0; l--) sweep(l, succ);
  }

  // Placement. Tall layers are split into several columns to keep the aspect ratio near 1.6.
  const nodeW = (v: number): number => request.nodes[v]?.width ?? 0;
  const nodeH = (v: number): number => request.nodes[v]?.height ?? 0;
  let area = 0;
  for (let v = 0; v < n; v++) area += (nodeW(v) + GAP_X) * (nodeH(v) + GAP_Y);
  const targetHeight = Math.max(Math.sqrt(area / ASPECT), 1);
  const positions: LayoutResult['positions'] = {};
  let x = 0;
  let maxY = 0;
  for (const layer of layers) {
    if (layer.length === 0) continue;
    let total = 0;
    for (const v of layer) total += nodeH(v) + GAP_Y;
    const columns = Math.max(1, Math.ceil(total / targetHeight));
    const perColumn = Math.ceil(layer.length / columns);
    for (let c = 0; c < columns; c++) {
      const chunk = layer.slice(c * perColumn, (c + 1) * perColumn);
      if (chunk.length === 0) continue;
      let width = 0;
      let y = 0;
      for (const v of chunk) {
        positions[request.nodes[v]?.id ?? ''] = { x, y };
        width = Math.max(width, nodeW(v));
        y += nodeH(v) + GAP_Y;
      }
      maxY = Math.max(maxY, y - GAP_Y);
      x += width + GAP_X;
    }
  }
  return { positions, width: Math.max(x - GAP_X, 0), height: maxY };
}
