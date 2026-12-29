import { describe, expect, it } from 'vitest';
import { drawQuestions } from './questions';

const pools = {
  '/pricing': ['p1', 'p2', 'p3', 'p4', 'p5'],
  '/products/*': ['g1', 'g2', 'g3'],
  '/products/lineage': ['l1', 'l2', 'l3', 'l4', 'l5', 'l6'],
  '*': ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'],
};

describe('drawQuestions', () => {
  it('is deterministic for a seed and varies across seeds', () => {
    expect(drawQuestions(pools, '/pricing', 7, 3)).toEqual(drawQuestions(pools, '/pricing', 7, 3));
    const sets = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => drawQuestions(pools, '/pricing', s, 3).join(',')));
    expect(sets.size).toBeGreaterThan(1);
  });
  it('draws n distinct ids from the most specific pool', () => {
    const r = drawQuestions(pools, '/products/lineage', 3, 4);
    expect(r).toHaveLength(4);
    expect(new Set(r).size).toBe(4);
    expect(r.every((id) => id.startsWith('l'))).toBe(true);
  });
  it('uses a prefix glob when there is no exact match, then falls back to "*"', () => {
    expect(drawQuestions(pools, '/products/embed', 1, 3).every((id) => id.startsWith('g'))).toBe(true);
    expect(drawQuestions(pools, '/unknown', 1, 3).every((id) => id.startsWith('d'))).toBe(true);
  });
  it('tops up from "*" when the route pool is small, without duplicates', () => {
    const r = drawQuestions(pools, '/products/embed', 1, 5);
    expect(r).toHaveLength(5);
    expect(new Set(r).size).toBe(5);
  });
  it('returns [] with no pools', () => {
    expect(drawQuestions({}, '/x', 1, 3)).toEqual([]);
  });
});
