import {
  categorical,
  darkColors,
  diverging,
  fontStacks,
  lightColors,
  motion,
  radius,
  sequential,
  shadow,
} from '@noesis/ui/tokens';

type Eight = readonly [string, string, string, string, string, string, string, string];

/**
 * Theme tokens. Values may be CSS variable references (`var(--chart-1, <fallback>)`); canvas
 * cannot read those, so `resolveTheme` turns them into concrete colours before ECharts sees them.
 * Concrete values and fallbacks come from `@noesis/ui/tokens` (never literals).
 */
export interface ChartTheme {
  /** Eight series colours, cycled. */
  palette: Eight;
  fontFamily: string;
  text: string;
  muted: string;
  grid: string;
  background: string;
  /** Corner radius in px for tiles and tables. */
  radius: number;
  /** Error text colour (chart error state). */
  danger?: string;
  tooltip?: {
    background: string;
    border: string;
    text: string;
    /** CSS box-shadow (HTML tooltip). */
    shadow: string;
    radius: number;
    /** Monospace family for figures. */
    monoFamily: string;
  };
  axis?: { line: string; label: string; fontSize: number };
  splitLine?: { color: string; type: 'dashed' | 'solid' };
  /** 7-step ramps for continuous / diverging encodings. */
  sequential?: readonly string[];
  diverging?: readonly string[];
  /** Default animation length in ms (<= 240; none under reduced motion). */
  animationDuration?: number;
}

const MONO_FALLBACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function concrete(mode: 'light' | 'dark'): ChartTheme {
  const c = mode === 'light' ? lightColors : darkColors;
  return {
    palette: categorical[mode],
    fontFamily: fontStacks.system,
    text: c.foreground,
    muted: c['muted-foreground'],
    grid: c.border,
    background: c.card,
    radius: radius.md,
    danger: c.danger,
    tooltip: {
      background: c.popover,
      border: c.border,
      text: c['popover-foreground'],
      shadow: shadow[mode].lg,
      radius: radius.md,
      monoFamily: MONO_FALLBACK,
    },
    axis: { line: c.input, label: c['muted-foreground'], fontSize: 12 },
    splitLine: { color: c.border, type: 'dashed' },
    sequential: sequential[mode],
    diverging: diverging[mode],
    animationDuration: motion.slow,
  };
}

/** Concrete Schematic light theme (no CSS needed: exports, SSR, tests). */
export const lightTheme: ChartTheme = /* @__PURE__ */ concrete('light');

/** Concrete Schematic dark theme. */
export const darkTheme: ChartTheme = /* @__PURE__ */ concrete('dark');

const v = (name: string, fallback: string): string => `var(--${name}, ${fallback})`;
const L = lightColors;
const cat = categorical.light;

/** Mapped to the @noesis/ui CSS variables, with light token fallbacks. Follows light/dark. */
export const defaultTheme: ChartTheme = {
  palette: [
    v('chart-1', cat[0]),
    v('chart-2', cat[1]),
    v('chart-3', cat[2]),
    v('chart-4', cat[3]),
    v('chart-5', cat[4]),
    v('chart-6', cat[5]),
    v('chart-7', cat[6]),
    v('chart-8', cat[7]),
  ],
  fontFamily: v('font-sans', fontStacks.system),
  text: v('foreground', L.foreground),
  muted: v('muted-foreground', L['muted-foreground']),
  grid: v('border', L.border),
  background: v('card', L.card),
  radius: radius.md,
  danger: v('danger', L.danger),
  tooltip: {
    background: v('popover', L.popover),
    border: v('border', L.border),
    text: v('popover-foreground', L['popover-foreground']),
    shadow: v('shadow-lg', shadow.light.lg),
    radius: radius.md,
    monoFamily: v('font-mono', MONO_FALLBACK),
  },
  axis: { line: v('input', L.input), label: v('muted-foreground', L['muted-foreground']), fontSize: 12 },
  splitLine: { color: v('border', L.border), type: 'dashed' },
  sequential: sequential.light.map((c, i) => v(`seq-${i + 1}`, c)),
  diverging: diverging.light.map((c, i) => v(`div-${i + 1}`, c)),
  animationDuration: motion.slow,
};

const VAR_RE = /^var\(\s*(--[\w-]+)\s*(?:,\s*([\s\S]+))?\)$/;

/** Resolves one token against computed styles; falls back to the var() fallback. */
export function resolveToken(value: string, read: (name: string) => string): string {
  const m = VAR_RE.exec(value.trim());
  if (!m) return value;
  const name = m[1];
  const fallback = m[2];
  const resolved = name ? read(name).trim() : '';
  if (resolved !== '') return resolved;
  return fallback !== undefined ? resolveToken(fallback.trim(), read) : value;
}

export function resolveTheme(theme: ChartTheme, read: (name: string) => string): ChartTheme {
  const r = (x: string): string => resolveToken(x, read);
  const p = theme.palette;
  const out: ChartTheme = {
    palette: [r(p[0]), r(p[1]), r(p[2]), r(p[3]), r(p[4]), r(p[5]), r(p[6]), r(p[7])],
    fontFamily: r(theme.fontFamily),
    text: r(theme.text),
    muted: r(theme.muted),
    grid: r(theme.grid),
    background: r(theme.background),
    radius: theme.radius,
  };
  if (theme.danger !== undefined) out.danger = r(theme.danger);
  if (theme.tooltip) {
    const t = theme.tooltip;
    out.tooltip = {
      background: r(t.background),
      border: r(t.border),
      text: r(t.text),
      shadow: r(t.shadow),
      radius: t.radius,
      monoFamily: r(t.monoFamily),
    };
  }
  if (theme.axis) out.axis = { ...theme.axis, line: r(theme.axis.line), label: r(theme.axis.label) };
  if (theme.splitLine) out.splitLine = { ...theme.splitLine, color: r(theme.splitLine.color) };
  if (theme.sequential) out.sequential = theme.sequential.map(r);
  if (theme.diverging) out.diverging = theme.diverging.map(r);
  if (theme.animationDuration !== undefined) out.animationDuration = theme.animationDuration;
  return out;
}
