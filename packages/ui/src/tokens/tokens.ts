/**
 * Noesis design tokens: the single source of truth (direction "Schematic", docs/design/direction.md).
 *
 * - Pure, typed constants only. No CSS, no React, no imports, so Node can load this file through
 *   type stripping (scripts/gen-ui-tokens.mjs) and bundlers can tree-shake unused groups.
 * - `src/styles/tokens.css` is GENERATED from this file. Never edit it by hand; run
 *   `node scripts/gen-ui-tokens.mjs` (CI runs it with `--check`).
 * - DOM code uses the CSS variables. Only canvas/non-CSS consumers (ECharts fallbacks, MapLibre,
 *   OG images, image export, the embed SDK default equality test) import these values.
 *
 * Keys of the colour maps are the CSS custom property names without the leading `--`.
 */

/** Light-mode colours. Core/action/status follow shadcn naming; `highlight` is Schematic's amber. */
export const lightColors = {
  background: '#F6F7F9',
  foreground: '#0D1522',
  surface: '#FFFFFF',
  card: '#FFFFFF',
  'card-foreground': '#0D1522',
  popover: '#FFFFFF',
  'popover-foreground': '#0D1522',
  muted: '#ECEFF3',
  'muted-foreground': '#4A5567',
  border: '#DCE1E8',
  input: '#7A8495',
  ring: '#1F4FD1',
  primary: '#1F4FD1',
  'primary-foreground': '#FFFFFF',
  secondary: '#ECEFF3',
  'secondary-foreground': '#0D1522',
  accent: '#ECEFF3',
  'accent-foreground': '#0D1522',
  highlight: '#B45309',
  'highlight-foreground': '#FFFFFF',
  success: '#0F7046',
  'success-foreground': '#FFFFFF',
  warning: '#965400',
  'warning-foreground': '#FFFFFF',
  danger: '#C0262D',
  'danger-foreground': '#FFFFFF',
  destructive: '#C0262D',
  'destructive-foreground': '#FFFFFF',
  /** Modal scrim (dialog, sheet). Not a text colour. */
  overlay: 'rgb(13 21 34 / 0.5)',
  // Map (Cartograph basemap under Schematic chrome, spec section 4.2)
  'map-land': '#F1EDE4',
  'map-water': '#D5E3E2',
  'map-road': '#FFFEFB',
  'map-label': '#5C5549',
  'map-label-halo': '#FFFEFB',
  'map-contour': '#E2DCCF',
  'map-boundary': '#7A7163',
  // Product family accents (brand-architecture §3)
  'family-data': '#1F4FD1',
  'family-data-foreground': '#FFFFFF',
  'family-geo': '#0D6B5B',
  'family-geo-foreground': '#FFFFFF',
  'family-developer-ai': '#B45309',
  'family-developer-ai-foreground': '#FFFFFF',
  'family-cloud': '#5B3DF5',
  'family-cloud-foreground': '#FFFFFF',
} as const;

export type ColorToken = keyof typeof lightColors;

/** Dark-mode colours (same keys as light). */
export const darkColors: Record<ColorToken, string> = {
  background: '#0A0D12',
  foreground: '#E6EBF2',
  surface: '#11161E',
  card: '#11161E',
  'card-foreground': '#E6EBF2',
  popover: '#11161E',
  'popover-foreground': '#E6EBF2',
  muted: '#19202A',
  'muted-foreground': '#9AA5B5',
  border: '#242D39',
  input: '#5F6B7D',
  ring: '#6F9BFF',
  primary: '#6F9BFF',
  'primary-foreground': '#06101F',
  secondary: '#19202A',
  'secondary-foreground': '#E6EBF2',
  accent: '#19202A',
  'accent-foreground': '#E6EBF2',
  highlight: '#F0A24A',
  'highlight-foreground': '#1A0F02',
  success: '#3CCB8A',
  'success-foreground': '#0A0D12',
  warning: '#F0B44C',
  'warning-foreground': '#0A0D12',
  danger: '#FF6E6E',
  'danger-foreground': '#0A0D12',
  destructive: '#FF6E6E',
  'destructive-foreground': '#0A0D12',
  overlay: 'rgb(0 0 0 / 0.6)',
  'map-land': '#1B1A16',
  'map-water': '#0F1D1D',
  'map-road': '#2C2A24',
  'map-label': '#A89F90',
  'map-label-halo': '#13120F',
  'map-contour': '#302D27',
  'map-boundary': '#8A8275',
  'family-data': '#6F9BFF',
  'family-data-foreground': '#06101F',
  'family-geo': '#4FBFA4',
  'family-geo-foreground': '#07170F',
  'family-developer-ai': '#F0A24A',
  'family-developer-ai-foreground': '#1A0F02',
  'family-cloud': '#9D8BFF',
  'family-cloud-foreground': '#0C0718',
};

export const colors = { light: lightColors, dark: darkColors } as const;

type Eight = readonly [string, string, string, string, string, string, string, string];
type Seven = readonly [string, string, string, string, string, string, string];

/** Categorical series colours `--chart-1..8`. Slot n keeps its hue family in both modes. */
export const categorical: { light: Eight; dark: Eight } = {
  light: ['#1F4FD1', '#D97400', '#00A69B', '#7D3125', '#A57CF7', '#3E7D5C', '#875179', '#696900'],
  dark: ['#6F9BFF', '#F7B531', '#007D64', '#CF0E00', '#6E5D9C', '#8EEDB4', '#C4769A', '#A69D63'],
};

/** Sequential ramp `--seq-1..7`, monotonic in L*. Dark runs dark to light. */
export const sequential: { light: Seven; dark: Seven } = {
  light: ['#E8EFFC', '#C6D6F7', '#9DB8F0', '#6F94E6', '#4570D8', '#2552BE', '#173A8C'],
  dark: ['#13203A', '#1A3160', '#22468C', '#2F5DB8', '#4C7FE0', '#7FA6F5', '#BDD0FF'],
};

/** Diverging ramp `--div-1..7`, neutral midpoint at 4, blue against orange (never red/green). */
export const diverging: { light: Seven; dark: Seven } = {
  light: ['#1A4FA8', '#5A86CF', '#A9C1E8', '#F1F1EF', '#F0C48F', '#D98A2B', '#9A5410'],
  dark: ['#8DB2FF', '#4F7ED6', '#2A4677', '#22262C', '#7A5226', '#C98431', '#F5B866'],
};

/** Atlas choropleth: 6 classes use `--seq-2..7` at this fill opacity over `--map-land`. */
export const choropleth = { fillOpacity: 0.72, firstSeqIndex: 2, classes: 6 } as const;

/** Font stacks. `--font-*` point at the next/font variables first, then local installs, then system. */
export const fontStacks = {
  sans: 'var(--font-plex-sans, "IBM Plex Sans"), ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: 'var(--font-plex-mono, "IBM Plex Mono"), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  display: 'var(--font-newsreader, "Newsreader"), Georgia, "Times New Roman", serif',
  /** No downloads: embed SDK default, canvas fallbacks, standalone HTML. */
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
} as const;

/** Type scale in px with line height and tracking (`--text-<name>`). */
export const typeScale = {
  display: { size: 56, lineHeight: 1.1, tracking: '-0.025em', weight: 600 },
  h1: { size: 36, lineHeight: 1.2, tracking: '-0.02em', weight: 600 },
  h2: { size: 24, lineHeight: 1.3, tracking: '-0.01em', weight: 600 },
  h3: { size: 18, lineHeight: 1.4, tracking: '0em', weight: 600 },
  body: { size: 15, lineHeight: 1.5, tracking: '0em', weight: 400 },
  small: { size: 13, lineHeight: 1.5, tracking: '0em', weight: 400 },
  caption: { size: 12, lineHeight: 1.4, tracking: '0em', weight: 400 },
} as const;

/** Corner radius in px (`--radius-<name>`). */
export const radius = { sm: 2, md: 4, lg: 6, xl: 8 } as const;

/** Near-flat elevation (`--shadow-<name>`); structure is drawn with borders. */
export const shadow = {
  light: {
    sm: '0 1px 0 rgb(13 21 34 / 0.05)',
    md: '0 1px 2px rgb(13 21 34 / 0.06), 0 0 0 1px rgb(13 21 34 / 0.04)',
    lg: '0 12px 28px -12px rgb(13 21 34 / 0.22)',
  },
  dark: {
    sm: '0 1px 0 rgb(0 0 0 / 0.5)',
    md: '0 1px 2px rgb(0 0 0 / 0.6), 0 0 0 1px rgb(255 255 255 / 0.03)',
    lg: '0 16px 32px -12px rgb(0 0 0 / 0.7)',
  },
} as const;

/** Calm motion: durations in ms and one easing without overshoot. */
export const motion = {
  fast: 100,
  base: 160,
  slow: 240,
  ease: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

/** Interactive control heights in px (WCAG 2.5.8 needs >= 24 with spacing). */
export const controlSize = { sm: 28, md: 32, lg: 40 } as const;
