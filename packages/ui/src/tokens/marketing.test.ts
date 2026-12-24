import { describe, expect, it } from 'vitest';
import { contrast } from './color-math';
import { colors } from './tokens';
import { marketingBands, marketingDark, marketingLight } from './marketing';

const LINES = ['line-lineage', 'line-embed', 'line-gitql'] as const;
const CHARTS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `chart-${n}` as 'chart-1');

describe.each([
  ['light', marketingLight],
  ['dark', marketingDark],
] as const)('marketing theme (%s)', (_name, c) => {
  it('keeps text at 4.5:1 on every surface', () => {
    for (const bg of [c.background, c.card, c.muted]) {
      for (const fg of [c.foreground, c['muted-foreground'], c.primary, ...LINES.map((l) => c[l])]) {
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(c['primary-foreground'], c.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps route name plates readable', () => {
    for (const k of CHARTS) expect(contrast(c.background, c[k])).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps control borders at 3:1', () => {
    expect(contrast(c.input, c.background)).toBeGreaterThanOrEqual(3);
  });
});

describe.each(Object.entries(marketingBands))('band %s', (_name, b) => {
  const c = (key: string) => {
    const value = b[key as keyof typeof b];
    if (!value) throw new Error(`Band is missing ${key}`);
    return value;
  };

  it('keeps text at 4.5:1 on the band and its raised surface', () => {
    for (const bg of [c('background'), c('card')]) {
      expect(contrast(c('foreground'), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c('muted-foreground'), bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(c('primary-foreground'), c('primary'))).toBeGreaterThanOrEqual(4.5);
  });
});

it('keeps the logo blue: the mark is filled with `primary`', () => {
  expect(marketingLight.primary).toBe(colors.light.primary);
  for (const c of [marketingDark, ...Object.values(marketingBands)]) {
    expect(c.primary).toBe(colors.dark.primary);
    expect(c['primary-foreground']).toBe(colors.dark['primary-foreground']);
  }
});
