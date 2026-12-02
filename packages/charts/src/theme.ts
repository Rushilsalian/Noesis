/**
 * Theme tokens. Values may be CSS variable references (`var(--accent, #4338ca)`); canvas cannot
 * read those, so `resolveTheme` turns them into concrete colours before ECharts sees them.
 */
export interface ChartTheme {
  /** Eight series colours, cycled. */
  palette: readonly [string, string, string, string, string, string, string, string];
  fontFamily: string;
  text: string;
  muted: string;
  grid: string;
  background: string;
  /** Corner radius in px for tiles and tables. */
  radius: number;
}

export const lightTheme: ChartTheme = {
  palette: ['#4338ca', '#0891b2', '#d97706', '#059669', '#db2777', '#7c3aed', '#65a30d', '#dc2626'],
  fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  text: '#111827',
  muted: '#6b7280',
  grid: '#e5e7eb',
  background: '#ffffff',
  radius: 8,
};

export const darkTheme: ChartTheme = {
  palette: ['#818cf8', '#22d3ee', '#fbbf24', '#34d399', '#f472b6', '#a78bfa', '#a3e635', '#f87171'],
  fontFamily: lightTheme.fontFamily,
  text: '#f3f4f6',
  muted: '#9ca3af',
  grid: '#1f2937',
  background: '#0b0f19',
  radius: 8,
};

/** Mapped to the app's CSS variables (apps/web globals.css), with light fallbacks. */
export const defaultTheme: ChartTheme = {
  palette: [
    'var(--accent, #4338ca)',
    'var(--noesis-chart-2, #0891b2)',
    'var(--noesis-chart-3, #d97706)',
    'var(--noesis-chart-4, #059669)',
    'var(--noesis-chart-5, #db2777)',
    'var(--noesis-chart-6, #7c3aed)',
    'var(--noesis-chart-7, #65a30d)',
    'var(--danger, #dc2626)',
  ],
  fontFamily: 'var(--font-sans, ui-sans-serif, system-ui, sans-serif)',
  text: 'var(--foreground, #111827)',
  muted: 'var(--muted, #6b7280)',
  grid: 'var(--border, #e5e7eb)',
  background: 'var(--background, #ffffff)',
  radius: 8,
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
  const r = (v: string): string => resolveToken(v, read);
  const p = theme.palette;
  return {
    palette: [r(p[0]), r(p[1]), r(p[2]), r(p[3]), r(p[4]), r(p[5]), r(p[6]), r(p[7])],
    fontFamily: r(theme.fontFamily),
    text: r(theme.text),
    muted: r(theme.muted),
    grid: r(theme.grid),
    background: r(theme.background),
    radius: theme.radius,
  };
}
