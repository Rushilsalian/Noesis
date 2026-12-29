/**
 * Marketing theme ("Control room", docs/design/direction-control-room.md): apps/main-site only.
 *
 * Overrides the Schematic tokens by name, so shared components pick it up unchanged.
 * `src/styles/marketing-tokens.css` is GENERATED from this file by scripts/gen-ui-tokens.mjs.
 */

const INK = '#15181B';
/** The logo's blues (tokens.ts `primary`). The mark is filled with `primary`, so these must not change. */
const BRAND = '#1F4FD1';
const BRAND_ON_DARK = '#6F9BFF';
const BRAND_INK = '#06101F';
const PAPER = '#FFFFFF';

export const marketingLight = {
  background: PAPER,
  foreground: INK,
  surface: PAPER,
  card: PAPER,
  'card-foreground': INK,
  popover: PAPER,
  'popover-foreground': INK,
  muted: '#F0F2F2',
  'muted-foreground': '#4B5357',
  border: '#D3D8D9',
  input: '#70797D',
  ring: BRAND,
  primary: BRAND,
  'primary-foreground': PAPER,
  secondary: '#F0F2F2',
  'secondary-foreground': INK,
  accent: '#F0F2F2',
  'accent-foreground': INK,
  success: '#0F7046',
  warning: '#965400',
  signal: BRAND,
  'signal-foreground': PAPER,
  'line-lineage': '#3B5FA8',
  'line-embed': '#A34A34',
  'line-gitql': '#2F7050',
  'family-data': BRAND,
  'family-data-foreground': PAPER,
  'chart-1': '#3B5FA8',
  'chart-2': '#A34A34',
  'chart-3': '#2F7050',
  'chart-4': '#6B4E97',
  'chart-5': '#855C17',
  'chart-6': '#27707A',
  'chart-7': '#97446C',
  'chart-8': '#59646A',
} as const;

export type MarketingToken = keyof typeof marketingLight;
type MarketingColors = Record<MarketingToken, string>;

export const marketingDark: MarketingColors = {
  background: '#08090C',
  foreground: '#E9EDEE',
  surface: '#0F1115',
  card: '#0F1115',
  'card-foreground': '#E9EDEE',
  popover: '#0F1115',
  'popover-foreground': '#E9EDEE',
  muted: '#121419',
  'muted-foreground': '#A0A8B4',
  border: '#23272F',
  input: '#697280',
  ring: BRAND_ON_DARK,
  primary: BRAND_ON_DARK,
  'primary-foreground': BRAND_INK,
  secondary: '#121419',
  'secondary-foreground': '#E9EDEE',
  accent: '#1B1E25',
  'accent-foreground': '#E9EDEE',
  success: '#3CCB8A',
  warning: '#F0B44C',
  signal: BRAND_ON_DARK,
  'signal-foreground': BRAND_INK,
  'line-lineage': '#9CB6E8',
  'line-embed': '#DE9D8B',
  'line-gitql': '#7FBF9F',
  'family-data': BRAND_ON_DARK,
  'family-data-foreground': BRAND_INK,
  'chart-1': '#9CB6E8',
  'chart-2': '#DE9D8B',
  'chart-3': '#7FBF9F',
  'chart-4': '#B9A3DC',
  'chart-5': '#D3B27A',
  'chart-6': '#79B8C0',
  'chart-7': '#D49AB8',
  'chart-8': '#9BA6B2',
};

/** Product bands: near-black in both modes, faintly tinted. The accent stays the brand blue. */
function band(background: string, raised: string, border: string): MarketingColors {
  return { ...marketingDark, background, surface: raised, card: raised, popover: raised, muted: raised, border };
}

export const marketingBands = {
  lineage: band('#080B12', '#0E131D', '#20293A'),
  embed: band('#0E0B0B', '#171313', '#322927'),
  gitql: band('#080D0B', '#0F1614', '#213029'),
} as const satisfies Record<string, MarketingColors>;

export type MarketingBand = keyof typeof marketingBands;

export const marketingFonts = {
  sans: 'var(--font-archivo, "Archivo"), ui-sans-serif, system-ui, sans-serif',
  mono: 'var(--font-martian-mono, "Martian Mono"), ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  display: 'var(--font-archivo, "Archivo"), ui-sans-serif, system-ui, sans-serif',
} as const;

export const marketingType = {
  display: { size: 'clamp(2.375rem, 5vw, 4.25rem)', lineHeight: '1.03', tracking: '-0.028em', weight: '560' },
  h1: { size: 'clamp(1.75rem, 2.6vw, 2.25rem)', lineHeight: '1.14', tracking: '-0.018em', weight: '560' },
  h2: { size: '1.375rem', lineHeight: '1.25', tracking: '-0.012em', weight: '600' },
  h3: { size: '1.0625rem', lineHeight: '1.35', tracking: '-0.005em', weight: '600' },
  body: { size: '1rem', lineHeight: '1.55', tracking: '0em', weight: '400' },
  small: { size: '0.875rem', lineHeight: '1.5', tracking: '0em', weight: '400' },
  caption: { size: '0.8125rem', lineHeight: '1.45', tracking: '0em', weight: '400' },
} as const;
