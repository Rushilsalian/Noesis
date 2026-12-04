import { describe, expect, it } from 'vitest';
import { applyThemeVars, DEFAULT_RADIUS, isSafeColor, isSafeFontFamily, validateTheme } from '../theme';
import { filtersEqual, normalizeFilters } from '../filters';

describe('theme validation', () => {
  it.each(['#fff', '#1a2b3c', '#1a2b3c80', 'rgb(1, 2, 3)', 'rgba(1,2,3,.5)', 'hsl(120 50% 40%)', 'rgb(0 0 0 / 50%)', 'rebeccapurple', 'var(--brand)', 'var(--brand, #fff)'])(
    'accepts %s',
    (c) => {
      expect(isSafeColor(c)).toBe(true);
    },
  );

  it.each([
    'red; background: url(//evil)',
    'url(https://evil/x.png)',
    'expression(alert(1))',
    '#fff}body{display:none',
    'rgb(1,2,3);color:red',
    'var(--x, url(evil))',
    'var(--x) var(--y)',
    '</style><script>',
    '',
    'a'.repeat(100),
  ])('rejects %j', (c) => {
    expect(isSafeColor(c)).toBe(false);
  });

  it('rejects non-strings', () => {
    expect(isSafeColor(12)).toBe(false);
    expect(isSafeColor(null)).toBe(false);
  });

  it('validates font families', () => {
    expect(isSafeFontFamily('Inter, "Helvetica Neue", sans-serif')).toBe(true);
    expect(isSafeFontFamily('x; background:url(a)')).toBe(false);
    expect(isSafeFontFamily('a{}')).toBe(false);
  });

  it('maps valid tokens to custom properties and reports rejected ones', () => {
    const t = validateTheme({
      text: '#111',
      surface: 'url(x)',
      palette: ['#4338ca', 'not a colour;', 'rgb(1,2,3)'],
      fontFamily: 'Inter, sans-serif',
      radius: 12,
      fontSize: 99,
    });
    expect(t.vars).toEqual({
      '--noesis-text': '#111',
      '--noesis-chart-1': '#4338ca',
      '--noesis-focus': '#4338ca', // 0.1.0 fallback: focus follows palette[0]
      '--noesis-chart-3': 'rgb(1,2,3)',
      '--noesis-font-family': 'Inter, sans-serif',
      '--noesis-radius': '12px',
    });
    expect(t.rejected).toEqual(['surface', 'palette[1]', 'fontSize']);
    expect(t.radius).toBe(12);
  });

  it('bounds radius to 0-24 and palette to 8 entries', () => {
    expect(validateTheme({ radius: 25 }).rejected).toEqual(['radius']);
    expect(validateTheme({ radius: -1 }).radius).toBe(DEFAULT_RADIUS);
    expect(validateTheme({ radius: 0 }).vars['--noesis-radius']).toBe('0px');
    expect(validateTheme({ palette: Array.from({ length: 9 }, () => '#fff') }).rejected).toEqual(['palette']);
  });

  it('handles missing and non-object themes', () => {
    expect(validateTheme(undefined).vars).toEqual({});
    expect(validateTheme(null).rejected).toEqual([]);
  });

  it('applies through setProperty only and clears stale tokens', () => {
    const set = new Map<string, string>();
    const el = {
      style: {
        setProperty: (k: string, v: string) => set.set(k, v),
        removeProperty: (k: string) => set.delete(k),
        cssText: '',
      },
    } as unknown as HTMLElement;
    applyThemeVars(el, validateTheme({ text: '#222', radius: 4 }));
    expect(set.get('--noesis-text')).toBe('#222');
    applyThemeVars(el, validateTheme({ radius: 6 }));
    expect(set.has('--noesis-text')).toBe(false);
    expect(set.get('--noesis-radius')).toBe('6px');
    expect(el.style.cssText).toBe('');
  });
});

describe('filter API helpers', () => {
  it('drops empty values and unknown keys', () => {
    const out = normalizeFilters(
      { a: 'x', b: '', c: [], d: { from: '2026-01-01', to: '' }, e: ['1'], fixed: 'v' },
      new Set(['a', 'b', 'c', 'd', 'e']),
    );
    expect(out).toEqual({ a: 'x', e: ['1'] });
  });
  it('keeps falsy but meaningful scalars', () => {
    expect(normalizeFilters({ n: 0, f: false })).toEqual({ n: 0, f: false });
  });
  it('compares structurally', () => {
    expect(filtersEqual({ a: ['x'], b: 1 }, { b: 1, a: ['x'] })).toBe(true);
    expect(filtersEqual({ a: 'x' }, { a: 'y' })).toBe(false);
    expect(filtersEqual({ a: 'x' }, {})).toBe(false);
  });
  it('returns a fresh object', () => {
    const src = { a: 'x' };
    expect(normalizeFilters(src)).not.toBe(src);
  });
});

describe('0.1.0 theme compatibility (input / focus fall back)', () => {
  const border = '#112233'; // no-hex: allow -- test sample
  const p0 = '#445566'; // no-hex: allow -- test sample
  const other = '#778899'; // no-hex: allow -- test sample
  it('only border: input follows border', () => {
    const v = validateTheme({ border }).vars;
    expect(v['--noesis-input']).toBe(border);
    expect(v['--noesis-border']).toBe(border);
  });
  it('only palette: focus is palette[0]', () => {
    const v = validateTheme({ palette: [p0, other] }).vars;
    expect(v['--noesis-focus']).toBe(p0);
  });
  it('explicit input and focus win', () => {
    const v = validateTheme({ border, input: other, palette: [p0], focus: other }).vars;
    expect(v['--noesis-input']).toBe(other);
    expect(v['--noesis-focus']).toBe(other);
  });
  it('no theme: no overrides, so the stylesheet defaults apply', () => {
    const v = validateTheme(undefined).vars;
    expect(v['--noesis-input']).toBeUndefined();
    expect(v['--noesis-focus']).toBeUndefined();
    expect(Object.keys(validateTheme({}).vars)).toEqual([]);
  });
});
