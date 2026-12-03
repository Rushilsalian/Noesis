import { describe, expect, it } from 'vitest';
import { buildClassing, classify, legendEntries } from './classing';

describe('quantile classing', () => {
  it('splits positives into 5 quantile bins and keeps zero separate', () => {
    const values = [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const c = buildClassing(values);
    expect(c.bins).toEqual([
      { min: 1, max: 2 },
      { min: 3, max: 4 },
      { min: 5, max: 6 },
      { min: 7, max: 8 },
      { min: 9, max: 10 },
    ]);
    expect(classify(0, c)).toBe(0);
    expect(classify(1, c)).toBe(1);
    expect(classify(2, c)).toBe(1);
    expect(classify(3, c)).toBe(2);
    expect(classify(10, c)).toBe(5);
  });

  it('collapses tied bins and never produces empty or overlapping bins', () => {
    const c = buildClassing([1, 1, 1, 1, 1, 1, 9]);
    expect(c.bins.length).toBeLessThan(5);
    let prev = 0;
    for (const b of c.bins) {
      expect(b.min).toBe(prev + 1);
      expect(b.max).toBeGreaterThanOrEqual(b.min);
      prev = b.max;
    }
    expect(prev).toBe(9);
  });

  it('handles all zeros and empty input', () => {
    expect(buildClassing([0, 0, 0]).bins).toEqual([]);
    expect(buildClassing([]).bins).toEqual([]);
    expect(classify(0, buildClassing([0]))).toBe(0);
  });

  it('gives the legend a zero class first and ranges after', () => {
    const entries = legendEntries(buildClassing([1, 2, 3, 4, 5]));
    expect(entries[0]).toMatchObject({ cls: 0, label: '0' });
    expect(entries.map((e) => e.cls)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(entries[1]?.label).toBe('1');
  });

  it('ignores non-finite and negative inputs', () => {
    const c = buildClassing([Number.NaN, -3, Infinity, 4]);
    expect(c.bins).toEqual([{ min: 1, max: 4 }]);
  });
});
