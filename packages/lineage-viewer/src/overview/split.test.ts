import { describe, expect, it } from 'vitest';
import { splitCluster } from './split';

/** `groups` communities of `size` nodes: a wheel each, joined in a ring by single edges. */
function communities(groups: number, size: number): Uint32Array {
  const edges: number[] = [];
  for (let g = 0; g < groups; g++) {
    for (let i = 1; i < size; i++) {
      edges.push(g * size, g * size + i);
      if (i > 1) edges.push(g * size + i - 1, g * size + i);
    }
    edges.push(g * size + 1, ((g + 1) % groups) * size + 2);
  }
  return Uint32Array.from(edges);
}

const covered = (parts: Int32Array[]): number[] => parts.flatMap((p) => [...p]).sort((a, b) => a - b);

describe('splitCluster', () => {
  it('puts every object in exactly one part and never exceeds the cap', () => {
    const count = 5000;
    let seed = 7;
    const next = (): number => (seed = (seed * 48271) % 2147483647) % count;
    const edges = Uint32Array.from({ length: 20_000 }, next);
    const parts = splitCluster(count, edges, 600);
    expect(covered(parts)).toEqual(Array.from({ length: count }, (_, i) => i));
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(600);
    expect(parts.length).toBeLessThan(25);
  });

  it('keeps communities whole', () => {
    const parts = splitCluster(8 * 300, communities(8, 300), 400);
    expect(parts).toHaveLength(8);
    for (const part of parts) expect(new Set([...part].map((n) => Math.floor(n / 300))).size).toBe(1);
  });

  it('packs isolated objects into full parts', () => {
    const parts = splitCluster(2500, new Uint32Array(0), 1000);
    expect(parts.map((p) => p.length)).toEqual([1000, 1000, 500]);
  });

  it('is deterministic', () => {
    const edges = communities(5, 100);
    expect(splitCluster(500, edges, 150)).toEqual(splitCluster(500, edges, 150));
  });
});
