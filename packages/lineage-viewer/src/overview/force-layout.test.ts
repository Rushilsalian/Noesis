import { describe, expect, it } from 'vitest';
import { computeForceLayout, iterationsFor, normaliseToUnitDisc } from './force-layout';
import { seedPositions } from './model';

describe('normaliseToUnitDisc', () => {
  it('centres on the centroid and keeps every point inside the unit disc', () => {
    const out = normaliseToUnitDisc(Float32Array.from([100, 100, 110, 100, 105, 120, 100, 120, 1000, 1000]));
    for (let i = 0; i < 5; i++) expect(Math.hypot(out[2 * i] ?? 9, out[2 * i + 1] ?? 9)).toBeLessThanOrEqual(1 + 1e-6);
  });

  it('puts coincident points at the origin', () => {
    expect([...normaliseToUnitDisc(Float32Array.from([3, 3, 3, 3]))]).toEqual([0, 0, 0, 0]);
  });
});

describe('computeForceLayout', () => {
  const n = 60;
  // two cliques of 30 nodes joined by one edge
  const pairs: number[] = [];
  for (const base of [0, 30]) {
    for (let i = 0; i < 30; i++) for (let j = i + 1; j < 30; j += 3) pairs.push(base + i, base + j);
  }
  pairs.push(0, 30);
  const input = { nodeCount: n, edges: Uint32Array.from(pairs), seed: seedPositions(n), iterations: 60 };

  it('returns one finite position per node inside the unit disc', () => {
    const out = computeForceLayout(input);
    expect(out).toHaveLength(n * 2);
    for (let i = 0; i < n; i++) {
      expect(Number.isFinite(out[2 * i])).toBe(true);
      expect(Math.hypot(out[2 * i] ?? 9, out[2 * i + 1] ?? 9)).toBeLessThanOrEqual(1 + 1e-5);
    }
  });

  it('is deterministic for the same input', () => {
    expect([...computeForceLayout(input)]).toEqual([...computeForceLayout(input)]);
  });

  it('pulls connected communities together', () => {
    const out = computeForceLayout(input);
    const centre = (from: number): [number, number] => {
      let x = 0;
      let y = 0;
      for (let i = from; i < from + 30; i++) {
        x += out[2 * i] ?? 0;
        y += out[2 * i + 1] ?? 0;
      }
      return [x / 30, y / 30];
    };
    const [ax, ay] = centre(0);
    const [bx, by] = centre(30);
    expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThan(0.2);
  });

  it('handles tiny and edgeless clusters', () => {
    expect(computeForceLayout({ nodeCount: 1, edges: new Uint32Array(0), seed: new Float32Array(2), iterations: 10 })).toHaveLength(2);
    expect(computeForceLayout({ nodeCount: 3, edges: new Uint32Array(0), seed: seedPositions(3), iterations: 10 })).toHaveLength(6);
  });

  it('spends fewer iterations on bigger clusters', () => {
    expect(iterationsFor(30)).toBeGreaterThan(iterationsFor(500));
    expect(iterationsFor(500)).toBeGreaterThan(iterationsFor(5000));
  });
});
