import Graph from 'graphology';
import forceAtlas2 from 'graphology-layout-forceatlas2';

export interface ForceLayoutInput {
  nodeCount: number;
  /** Flat pairs of node indices (a0, b0, a1, b1, ...). */
  edges: Uint32Array;
  /** Starting positions, x then y per node. */
  seed: Float32Array;
  iterations: number;
}

/** Past this many nodes ForceAtlas2 uses the Barnes-Hut approximation. */
export const BARNES_HUT_ABOVE = 150;
/** The outermost 5% of nodes are pulled in so one outlier does not shrink everyone else. */
const OUTLIER_QUANTILE = 0.95;

/** How many ForceAtlas2 iterations a cluster of this size gets. */
export function iterationsFor(nodeCount: number): number {
  if (nodeCount <= 60) return 150;
  if (nodeCount <= 400) return 50;
  if (nodeCount <= 2000) return 40;
  return 25;
}

/**
 * Scales positions into the unit disc around their centroid. Nodes beyond the 95th percentile radius
 * are clamped to the rim. Works in place on x/y pairs and returns the same array.
 */
export function normaliseToUnitDisc(positions: Float32Array): Float32Array {
  const n = positions.length / 2;
  if (n === 0) return positions;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    cx += positions[2 * i] ?? 0;
    cy += positions[2 * i + 1] ?? 0;
  }
  cx /= n;
  cy /= n;
  const radii = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    radii[i] = Math.hypot((positions[2 * i] ?? 0) - cx, (positions[2 * i + 1] ?? 0) - cy);
  }
  const sorted = Float32Array.from(radii).sort();
  const scale = sorted[Math.min(n - 1, Math.floor(n * OUTLIER_QUANTILE))] ?? 0;
  for (let i = 0; i < n; i++) {
    const dx = (positions[2 * i] ?? 0) - cx;
    const dy = (positions[2 * i + 1] ?? 0) - cy;
    if (scale <= 1e-9) {
      positions[2 * i] = 0;
      positions[2 * i + 1] = 0;
      continue;
    }
    const k = Math.min(1, scale / Math.max(radii[i] ?? 0, 1e-12)) / scale;
    positions[2 * i] = dx * k;
    positions[2 * i + 1] = dy * k;
  }
  return positions;
}

/** ForceAtlas2 over one cluster. Runs in the worker; returns positions in the unit disc. */
export function computeForceLayout(input: ForceLayoutInput): Float32Array {
  const { nodeCount, edges, seed, iterations } = input;
  if (nodeCount <= 1) return new Float32Array(nodeCount * 2);
  const graph = new Graph({ type: 'undirected', multi: false, allowSelfLoops: false });
  for (let i = 0; i < nodeCount; i++) {
    graph.addNode(String(i), { x: seed[2 * i] ?? 0, y: seed[2 * i + 1] ?? 0 });
  }
  for (let i = 0; i + 1 < edges.length; i += 2) {
    const a = String(edges[i]);
    const b = String(edges[i + 1]);
    if (a !== b) graph.mergeEdge(a, b);
  }
  if (graph.size > 0) {
    forceAtlas2.assign(graph, {
      iterations,
      settings: {
        ...forceAtlas2.inferSettings(graph),
        barnesHutOptimize: nodeCount > BARNES_HUT_ABOVE,
        gravity: 1.2,
        slowDown: 2,
      },
    });
  }
  const out = new Float32Array(nodeCount * 2);
  for (let i = 0; i < nodeCount; i++) {
    out[2 * i] = Number(graph.getNodeAttribute(String(i), 'x'));
    out[2 * i + 1] = Number(graph.getNodeAttribute(String(i), 'y'));
  }
  return normaliseToUnitDisc(out);
}
