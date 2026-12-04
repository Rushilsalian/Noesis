import { describe, expect, it } from 'vitest';
import { categorical, fontStacks, lightColors, radius } from '@noesis/ui/tokens';
import { STYLE_TEXT, THEME_DEFAULTS } from '../styles';
import { applyThemeVars, validateTheme } from '../theme';

/** `--noesis-*` declarations of the `:host` rule, parsed back out of the stylesheet. */
function hostDefaults(): Map<string, string> {
  const host = /:host\{([^}]*)\}/.exec(STYLE_TEXT)?.[1] ?? '';
  const out = new Map<string, string>();
  for (const decl of host.split(';')) {
    const i = decl.indexOf(':');
    const name = decl.slice(0, i).trim();
    if (name.startsWith('--noesis-')) out.set(name, decl.slice(i + 1).trim());
  }
  return out;
}

describe('embed SDK neutral default (Schematic light, spec section 4.4)', () => {
  it('stylesheet :host declares exactly THEME_DEFAULTS', () => {
    expect(Object.fromEntries(hostDefaults())).toEqual(THEME_DEFAULTS);
  });

  it('defaults equal @noesis/ui tokens', () => {
    expect(THEME_DEFAULTS).toEqual({
      '--noesis-text': lightColors.foreground,
      '--noesis-muted': lightColors['muted-foreground'],
      '--noesis-grid': lightColors.border,
      '--noesis-background': 'transparent',
      '--noesis-surface': lightColors.surface,
      '--noesis-border': lightColors.border,
      '--noesis-input': lightColors.input,
      '--noesis-danger': lightColors.danger,
      '--noesis-focus': lightColors.primary,
      '--noesis-radius': `${radius.md}px`,
      '--noesis-font-size': '14px',
      '--noesis-font-family': fontStacks.system,
      ...Object.fromEntries(categorical.light.map((c, i) => [`--noesis-chart-${i + 1}`, c])),
    });
  });

  it('form controls use the input token (>= 3:1 on surface), decorative borders keep border', () => {
    expect(STYLE_TEXT).toMatch(/\.nd-btn\{[^}]*border:1px solid var\(--noesis-input\)/);
    expect(STYLE_TEXT).toContain('.nd-card{grid-column:var(--nd-col,1/-1);min-width:0;background:var(--noesis-surface);border:1px solid var(--noesis-border)');
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    };
    const [a, b] = [lum(THEME_DEFAULTS['--noesis-input']), lum(THEME_DEFAULTS['--noesis-surface'])].sort((x, y) => y - x);
    expect((a! + 0.05) / (b! + 0.05)).toBeGreaterThanOrEqual(3);
  });

  it('uses the danger and focus tokens instead of literals', () => {
    expect(STYLE_TEXT).toContain('.nd-state[role=alert]{color:var(--noesis-danger)}');
    expect(STYLE_TEXT).toContain('outline:2px solid var(--noesis-focus)');
    // Outside :host, rules only reference variables.
    const rules = STYLE_TEXT.replace(/:host\{[^}]*\}/, '');
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  it('every default can be overridden by a customer theme (inline host properties win)', () => {
    const theme = validateTheme({
      text: '#010101',
      muted: '#020202',
      grid: '#030303',
      background: '#040404',
      surface: '#050505',
      border: '#060606',
      input: '#090909',
      danger: '#070707',
      focus: '#080808',
      radius: 9,
      fontSize: 15,
      fontFamily: 'Brand Sans, sans-serif',
      palette: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'],
    });
    expect(theme.rejected).toEqual([]);
    const set = new Map<string, string>();
    const el = {
      style: { setProperty: (k: string, v: string) => set.set(k, v), removeProperty: (k: string) => set.delete(k) },
    } as unknown as HTMLElement;
    applyThemeVars(el, theme);
    for (const [name, value] of hostDefaults()) {
      if (name === '--noesis-background' && value === 'transparent') {
        expect(set.get(name)).toBe('#040404');
        continue;
      }
      expect(set.has(name), `${name} is overridable`).toBe(true);
      expect(set.get(name), name).not.toBe(value);
    }
    expect(set.get('--noesis-input')).toBe('#090909');
    expect(set.get('--noesis-danger')).toBe('#070707');
    expect(set.get('--noesis-focus')).toBe('#080808');
  });
});
