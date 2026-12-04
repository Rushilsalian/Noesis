import type { EmbedTheme } from './types';

const HEX = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
// Function notation with only digits, separators and unit characters inside: no nesting, no url(), no quotes.
const FN = /^(?:rgb|rgba|hsl|hsla)\(\s*[\d.]+(?:deg|%)?(?:\s*[,\s/]\s*[\d.]+%?){2,3}\s*\)$/i;
const NAMED = /^[a-zA-Z]{3,24}$/;
const VAR = /^var\(\s*--[\w-]{1,48}\s*(?:,\s*(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24})\s*)?\)$/;
const FONT = /^[\w\s,"'-]+$/;

/** True for a hex, rgb(a), hsl(a), named colour or `var(--x[, fallback])`. */
export function isSafeColor(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 64) return false;
  const v = value.trim();
  return HEX.test(v) || FN.test(v) || NAMED.test(v) || VAR.test(v);
}

export function isSafeFontFamily(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200 && FONT.test(value);
}

function inRange(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

export interface ThemeTokens {
  /** CSS custom property name (with leading dashes) to value. */
  vars: Record<string, string>;
  /** Names of theme keys that were ignored. */
  rejected: string[];
  /** Validated corner radius in px (default 4), for components that need a number. */
  radius: number;
}

export const DEFAULT_RADIUS = 4;

const COLOR_KEYS = ['text', 'muted', 'grid', 'background', 'surface', 'border', 'input', 'danger', 'focus'] as const;

/**
 * Validates a host theme and turns it into CSS custom properties. Values are applied with
 * `style.setProperty`, never concatenated into stylesheet text, so a bad value cannot add rules.
 * Invalid entries are dropped (and listed in `rejected`).
 */
export function validateTheme(theme: EmbedTheme | undefined | null): ThemeTokens {
  const vars: Record<string, string> = {};
  const rejected: string[] = [];
  if (!theme || typeof theme !== 'object') return { vars, rejected, radius: DEFAULT_RADIUS };
  const t = theme as Record<string, unknown>;
  for (const key of COLOR_KEYS) {
    if (t[key] === undefined) continue;
    if (isSafeColor(t[key])) vars[`--noesis-${key}`] = (t[key] as string).trim();
    else rejected.push(key);
  }
  if (t['palette'] !== undefined) {
    const p = t['palette'];
    if (!Array.isArray(p) || p.length > 8) {
      rejected.push('palette');
    } else {
      p.forEach((c: unknown, i) => {
        if (isSafeColor(c)) vars[`--noesis-chart-${i + 1}`] = c.trim();
        else rejected.push(`palette[${i}]`);
      });
    }
  }
  // 0.1.0 compatibility: form controls used `border` and the focus ring used chart-1. A host that
  // sets those but not the newer `input` / `focus` keeps its look. Explicit values always win.
  if (t['input'] === undefined && vars['--noesis-border'] !== undefined) {
    vars['--noesis-input'] = vars['--noesis-border'];
  }
  if (t['focus'] === undefined && vars['--noesis-chart-1'] !== undefined) {
    vars['--noesis-focus'] = vars['--noesis-chart-1'];
  }
  if (t['fontFamily'] !== undefined) {
    if (isSafeFontFamily(t['fontFamily'])) vars['--noesis-font-family'] = t['fontFamily'].trim();
    else rejected.push('fontFamily');
  }
  if (t['radius'] !== undefined) {
    if (inRange(t['radius'], 0, 24)) vars['--noesis-radius'] = `${t['radius']}px`;
    else rejected.push('radius');
  }
  if (t['fontSize'] !== undefined) {
    if (inRange(t['fontSize'], 10, 24)) vars['--noesis-font-size'] = `${t['fontSize']}px`;
    else rejected.push('fontSize');
  }
  const radius = typeof t['radius'] === 'number' && !rejected.includes('radius') ? t['radius'] : DEFAULT_RADIUS;
  return { vars, rejected, radius };
}

const ALL_VARS = [
  '--noesis-text',
  '--noesis-muted',
  '--noesis-grid',
  '--noesis-background',
  '--noesis-surface',
  '--noesis-border',
  '--noesis-input',
  '--noesis-danger',
  '--noesis-focus',
  '--noesis-font-family',
  '--noesis-radius',
  '--noesis-font-size',
  ...Array.from({ length: 8 }, (_, i) => `--noesis-chart-${i + 1}`),
];

/** Applies validated tokens to an element, clearing tokens a previous theme set. */
export function applyThemeVars(el: HTMLElement, tokens: ThemeTokens): void {
  for (const name of ALL_VARS) {
    const value = tokens.vars[name];
    if (value === undefined) el.style.removeProperty(name);
    else el.style.setProperty(name, value);
  }
}
