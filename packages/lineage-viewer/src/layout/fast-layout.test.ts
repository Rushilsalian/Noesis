import { describe, expect, it } from 'vitest';
import { FAST_LAYOUT_ABOVE, fastLayout } from './fast-layout';
import type { LayoutRequest } from './types';

function graph(n: number, edgesPer: number, seed = 3, cyclic = false): LayoutRequest {
  let s = seed;
  const rnd = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
  const nodes = Array.from({ length: n }, (_, i) => ({ id: `n${i}`, width: 208, height: 56 }));
  const edges: LayoutRequest['edges'] = [];
  for (let i = 0; i < n * edgesPer; i++) {
    const a = Math.floor(rnd() * n);
    const b = Math.floor(rnd() * n);
    if (a === b) continue;
    const [from, to] = cyclic || a < b ? [a, b] : [b, a];
    edges.push({ id: `e${i}`, source: `n${from}`, target: `n${to}` });
  }
  return { nodes, edges };
}

function overlaps(req: LayoutRequest, pos: Record<string, { x: number; y: number }>): number {
  const boxes = req.nodes.map((n) => ({ ...(pos[n.id] as { x: number; y: number }), w: n.width, h: n.height }));
  boxes.sort((a, b) => a.x - b.x);
  let count = 0;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i] as (typeof boxes)[number];
      const b = boxes[j] as (typeof boxes)[number];
      if (b.x >= a.x + a.w) break;
      if (a.y < b.y + b.h && b.y < a.y + a.h) count++;
    }
  }
  return count;
}

describe('fastLayout', () => {
  it('is used above the threshold', () => {
    expect(FAST_LAYOUT_ABOVE).toBe(300);
  });

  it('handles empty and single-node input', () => {
    expect(fastLayout({ nodes: [], edges: [] })).toEqual({ positions: {}, width: 0, height: 0 });
    const one = fastLayout({ nodes: [{ id: 'a', width: 10, height: 5 }], edges: [] });
    expect(one.positions['a']).toEqual({ x: 0, y: 0 });
  });

  it('places every node, with no overlaps', () => {
    const req = graph(600, 2);
    const out = fastLayout(req);
    expect(Object.keys(out.positions)).toHaveLength(600);
    expect(overlaps(req, out.positions)).toBe(0);
    expect(out.width).toBeGreaterThan(0);
    expect(out.height).toBeGreaterThan(0);
  });

  it('puts every source left of its target for acyclic input', () => {
    const req = graph(500, 2);
    const { positions } = fastLayout(req);
    for (const e of req.edges) {
      const a = positions[e.source];
      const b = positions[e.target];
      expect((a?.x ?? 0) + 208).toBeLessThanOrEqual(b?.x ?? -1);
    }
  });

  it('copes with cycles and self loops without overlaps', () => {
    const req = graph(400, 3, 9, true);
    req.edges.push({ id: 'self', source: 'n1', target: 'n1' }, { id: 'back', source: 'n2', target: 'n1' }, { id: 'fwd', source: 'n1', target: 'n2' });
    const out = fastLayout(req);
    expect(Object.keys(out.positions)).toHaveLength(400);
    expect(overlaps(req, out.positions)).toBe(0);
  });

  it('is deterministic', () => {
    const req = graph(500, 2);
    expect(fastLayout(req, 0)).toEqual(fastLayout(req, 0));
  });

  it('keeps the result near the 1.6:1 aspect ratio', () => {
    const out = fastLayout(graph(1500, 2));
    const ratio = out.width / out.height;
    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(6);
  });

  it('lays out 2,000 nodes well under a second', () => {
    const req = graph(2000, 3);
    const t = performance.now();
    fastLayout(req);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});
