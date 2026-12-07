import { describe, expect, it } from 'vitest';
import {
  composite,
  contrast,
  deltaEAs,
  lightness,
  minAdjacentDeltaEWorst,
  minPairwiseDeltaE,
  VISIONS,
} from './color-math';
import {
  categorical,
  choropleth,
  colors,
  darkColors,
  diverging,
  lightColors,
  sequential,
  type ColorToken,
} from './tokens';

type Mode = 'light' | 'dark';
const MODES: readonly Mode[] = ['light', 'dark'];
const HEX = /^#[0-9A-F]{6}$/;

/** Pairs and measured ratios from docs/design/direction.md ("Schematic", measured contrast). */
const DIRECTION_PAIRS: readonly [ColorToken, ColorToken, number, number, number][] = [
  // fg, bg, light, dark, minimum
  ['foreground', 'background', 17.07, 16.24, 4.5],
  ['foreground', 'surface', 18.3, 15.15, 4.5],
  ['foreground', 'muted', 15.87, 13.68, 4.5],
  ['muted-foreground', 'background', 7.03, 7.81, 4.5],
  ['muted-foreground', 'surface', 7.54, 7.28, 4.5],
  ['muted-foreground', 'muted', 6.53, 6.57, 4.5],
  ['primary-foreground', 'primary', 6.78, 7.09, 4.5],
  ['highlight-foreground', 'highlight', 5.02, 8.96, 4.5],
  ['primary', 'background', 6.33, 7.24, 4.5],
  ['primary', 'surface', 6.78, 6.75, 4.5],
  ['success', 'surface', 6.13, 8.73, 4.5],
  ['warning', 'surface', 5.89, 9.8, 4.5],
  ['danger', 'surface', 5.9, 6.66, 4.5],
  ['success', 'background', 5.72, 9.36, 4.5],
  ['warning', 'background', 5.5, 10.51, 4.5],
  ['danger', 'background', 5.51, 7.14, 4.5],
  ['input', 'surface', 3.78, 3.36, 3],
  ['input', 'background', 3.52, 3.6, 3],
  ['ring', 'background', 6.33, 7.24, 3],
  ['ring', 'surface', 6.78, 6.75, 3],
];

/** Additional pairs the shadcn naming introduces (no direction.md number; threshold only). */
const EXTRA_PAIRS: readonly [ColorToken, ColorToken, number][] = [
  ['card-foreground', 'card', 4.5],
  ['popover-foreground', 'popover', 4.5],
  ['secondary-foreground', 'secondary', 4.5],
  ['accent-foreground', 'accent', 4.5],
  ['muted-foreground', 'card', 4.5],
  ['success-foreground', 'success', 4.5],
  ['warning-foreground', 'warning', 4.5],
  ['danger-foreground', 'danger', 4.5],
  ['destructive-foreground', 'destructive', 4.5],
  ['danger', 'card', 4.5],
  ['primary', 'card', 4.5],
  ['map-label', 'map-label-halo', 4.5],
  ['map-label', 'map-land', 4.5],
  ['map-boundary', 'map-land', 3],
  ['family-data-foreground', 'family-data', 4.5],
  ['family-data', 'surface', 4.5],
  ['family-data', 'background', 4.5],
  ['family-geo-foreground', 'family-geo', 4.5],
  ['family-geo', 'surface', 4.5],
  ['family-geo', 'background', 4.5],
  ['family-developer-ai-foreground', 'family-developer-ai', 4.5],
  ['family-developer-ai', 'surface', 4.5],
  ['family-developer-ai', 'background', 4.5],
  ['family-cloud-foreground', 'family-cloud', 4.5],
  ['family-cloud', 'surface', 4.5],
  ['family-cloud', 'background', 4.5],
];

const round2 = (n: number): number => Math.round(n * 100) / 100;

describe('token shape', () => {
  it('light and dark define the same keys, all opaque hex except the scrim', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort());
    for (const mode of MODES) {
      for (const [k, v] of Object.entries(colors[mode])) {
        if (k === 'overlay') expect(v).toMatch(/^rgb\(/);
        else expect(v, `${mode} ${k}`).toMatch(HEX);
      }
    }
  });

  it('aliases follow shadcn semantics', () => {
    for (const mode of MODES) {
      const c = colors[mode];
      expect(c.card).toBe(c.surface);
      expect(c.secondary).toBe(c.muted);
      expect(c.accent).toBe(c.muted);
      expect(c.destructive).toBe(c.danger);
    }
  });
});

describe('contrast (WCAG 2.x)', () => {
  for (const [fg, bg, light, dark, min] of DIRECTION_PAIRS) {
    it(`${fg} on ${bg} matches direction.md and passes ${min}:1`, () => {
      const l = contrast(lightColors[fg], lightColors[bg]);
      const d = contrast(darkColors[fg], darkColors[bg]);
      expect(round2(l)).toBeCloseTo(light, 2);
      expect(round2(d)).toBeCloseTo(dark, 2);
      expect(l).toBeGreaterThanOrEqual(min);
      expect(d).toBeGreaterThanOrEqual(min);
    });
  }

  for (const [fg, bg, min] of EXTRA_PAIRS) {
    it(`${fg} on ${bg} >= ${min}:1 in both modes`, () => {
      for (const mode of MODES)
        expect(contrast(colors[mode][fg], colors[mode][bg]), mode).toBeGreaterThanOrEqual(min);
    });
  }

  it('success text on its 10% tint (badges) matches direction.md 5.31 / 7.39', () => {
    const l = contrast(
      lightColors.success,
      composite(lightColors.success, lightColors.surface, 0.1),
    );
    const d = contrast(darkColors.success, composite(darkColors.success, darkColors.surface, 0.1));
    expect(l).toBeGreaterThanOrEqual(4.5);
    expect(d).toBeGreaterThanOrEqual(4.5);
    expect(round2(l)).toBeCloseTo(5.31, 1);
    expect(round2(d)).toBeCloseTo(7.39, 1);
  });
});

describe('data-viz palettes', () => {
  it('every categorical colour is >= 3:1 against the card surface (WCAG 1.4.11)', () => {
    for (const mode of MODES) {
      for (const c of categorical[mode])
        expect(contrast(c, colors[mode].card), `${mode} ${c}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('categorical min ΔE00 (all 8) matches direction.md and stays >= 10 for every vision type', () => {
    const documented: Record<Mode, Record<string, number>> = {
      light: { normal: 17.5, protan: 11.5, deutan: 11.0, tritan: 13.8 },
      dark: { normal: 19.5, protan: 14.8, deutan: 16.6, tritan: 14.9 },
    };
    for (const mode of MODES) {
      for (const v of VISIONS) {
        const d = minPairwiseDeltaE(categorical[mode], v);
        expect(d, `${mode} ${v}`).toBeGreaterThanOrEqual(10);
        expect(Math.round(d * 10) / 10, `${mode} ${v}`).toBeCloseTo(documented[mode][v]!, 1);
      }
    }
  });

  it('sequential ramps are monotonic in L* (light: descending, dark: ascending)', () => {
    const l = sequential.light.map(lightness);
    const d = sequential.dark.map(lightness);
    for (let i = 1; i < 7; i++) {
      expect(l[i]!).toBeLessThan(l[i - 1]!);
      expect(d[i]!).toBeGreaterThan(d[i - 1]!);
    }
  });

  it('sequential adjacent ΔE00 (worst CVD) matches direction.md 8.4 / 7.1', () => {
    expect(minAdjacentDeltaEWorst(sequential.light)).toBeGreaterThanOrEqual(8.35);
    expect(minAdjacentDeltaEWorst(sequential.dark)).toBeGreaterThanOrEqual(7.05);
  });

  it('diverging ramps have a near-surface midpoint and well separated arms', () => {
    for (const mode of MODES) {
      const r = diverging[mode];
      const mid = lightness(r[3]);
      const surface = lightness(colors[mode].surface);
      expect(Math.abs(mid - surface), mode).toBeLessThan(10);
      for (const v of VISIONS)
        expect(deltaEAs(r[0], r[6], v), `${mode} ${v}`).toBeGreaterThanOrEqual(20);
      // each arm moves monotonically away from the midpoint in L*
      const L = r.map(lightness);
      const toward = mode === 'light' ? 1 : -1;
      expect((L[1]! - L[0]!) * toward).toBeGreaterThan(0);
      expect((L[2]! - L[1]!) * toward).toBeGreaterThan(0);
      expect((L[5]! - L[6]!) * toward).toBeGreaterThan(0);
      expect((L[4]! - L[5]!) * toward).toBeGreaterThan(0);
    }
  });
});

describe('Atlas choropleth over the warm basemap (spec section 4.2)', () => {
  for (const mode of MODES) {
    const land = colors[mode]['map-land'];
    const start = choropleth.firstSeqIndex - 1;
    const classes = sequential[mode]
      .slice(start, start + choropleth.classes)
      .map((c) => composite(c, land, choropleth.fillOpacity));

    it(`${mode}: uses seq-2..7, composited at fill-opacity ${choropleth.fillOpacity}`, () => {
      expect(classes).toHaveLength(6);
    });

    it(`${mode}: adjacent classes ΔE00 >= 6 under the worst CVD`, () => {
      expect(minAdjacentDeltaEWorst(classes)).toBeGreaterThanOrEqual(6);
    });

    it(`${mode}: class 1 vs land ΔE00 >= 10 under every vision type`, () => {
      for (const v of VISIONS) expect(deltaEAs(classes[0]!, land, v), v).toBeGreaterThanOrEqual(10);
    });
  }
});
