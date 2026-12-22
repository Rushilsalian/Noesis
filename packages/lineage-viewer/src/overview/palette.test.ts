import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PALETTE_TOKENS, normaliseRgb, resolvePalette, mixRgb, type PaletteToken } from './palette';

describe('overview palette', () => {
  it('reads every slot through the resolver with the token names of the type palette', () => {
    const asked: PaletteToken[] = [];
    const palette = resolvePalette((token) => {
      asked.push(token);
      return `value of ${token}`;
    });
    expect(palette.types.table).toBe('value of --chart-1');
    expect(palette.types.view).toBe('value of --chart-3');
    expect(palette.types.procedure).toBe('value of --chart-2');
    expect(palette.types.function).toBe('value of --chart-5');
    expect(palette.types.script).toBe('value of --chart-6');
    expect(palette.selected).toBe('value of --primary');
    expect(new Set(asked)).toEqual(new Set(Object.values(PALETTE_TOKENS)));
  });

  it('re-resolving after a theme change picks up the new values', () => {
    let dark = false;
    const resolver = (token: PaletteToken): string => (dark ? `dark${token}` : `light${token}`);
    const light = resolvePalette(resolver);
    dark = true;
    const next = resolvePalette(resolver);
    expect(light.label).not.toBe(next.label);
  });

  it('normalises computed rgb colours and rejects other syntaxes', () => {
    expect(normaliseRgb('rgb(31, 79, 209)')).toBe('rgb(31, 79, 209)');
    expect(normaliseRgb('rgba(31 79 209 / 0.5)')).toBe('rgb(31, 79, 209)');
    expect(normaliseRgb('oklch(0.5 0.1 200)')).toBeNull();
  });

  it('mixes a colour over its backdrop without leaving any transparency', () => {
    expect(mixRgb('rgb(0, 100, 200)', 'rgb(200, 100, 0)', 0.25)).toBe('rgb(150, 100, 50)');
    expect(mixRgb('rgb(1, 2, 3)', 'rgb(9, 9, 9)', 7)).toBe('rgb(1, 2, 3)');
    expect(mixRgb('not a colour', 'rgb(9, 9, 9)', 0.5)).toBe('not a colour');
  });

  it('contains no colour literals (colours come from CSS tokens)', () => {
    const files = ['palette.ts', 'sigma-graph.ts', 'lod.ts'].map((f) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'));
    for (const source of files) expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
