/**
 * Marketing theme ("Wayfinding", docs/design/direction-wayfinding.md): apps/main-site only.
 *
 * Overrides the Schematic tokens by name, so shared components pick it up unchanged.
 * `src/styles/marketing-tokens.css` is GENERATED from this file by scripts/gen-ui-tokens.mjs.
 */

const INK = '#15181B';
const SIGNAL = '#FFCC1A';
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
  ring: INK,
  primary: INK,
  'primary-foreground': PAPER,
  secondary: '#F0F2F2',
  'secondary-foreground': INK,
  accent: '#F0F2F2',
  'accent-foreground': INK,
  success: '#0F7046',
  warning: '#965400',
  signal: SIGNAL,
  'signal-foreground': INK,
  'line-lineage': '#0A57C2',
  'line-embed': '#C8321A',
  'line-gitql': '#0A7346',
  'family-data': '#0A57C2',
  'family-data-foreground': PAPER,
  'chart-1': '#0A57C2',
  'chart-2': '#C8321A',
  'chart-3': '#0A7346',
  'chart-4': '#7A3E9D',
  'chart-5': '#9A5400',
  'chart-6': '#00737F',
  'chart-7': '#B5226E',
  'chart-8': '#59646A',
} as const;

export type MarketingToken = keyof typeof marketingLight;
type MarketingColors = Record<MarketingToken, string>;

export const marketingDark: MarketingColors = {
  background: '#0E1113',
  foreground: '#F1F4F4',
  surface: '#171B1E',
  card: '#171B1E',
  'card-foreground': '#F1F4F4',
  popover: '#171B1E',
  'popover-foreground': '#F1F4F4',
  muted: '#1E2427',
  'muted-foreground': '#A8B1B5',
  border: '#30383C',
  input: '#768186',
  ring: SIGNAL,
  primary: SIGNAL,
  'primary-foreground': INK,
  secondary: '#1E2427',
  'secondary-foreground': '#F1F4F4',
  accent: '#1E2427',
  'accent-foreground': '#F1F4F4',
  success: '#3CCB8A',
  warning: '#F0B44C',
  signal: SIGNAL,
  'signal-foreground': INK,
  'line-lineage': '#7DB2FF',
  'line-embed': '#FF8F75',
  'line-gitql': '#55CC92',
  'family-data': '#7DB2FF',
  'family-data-foreground': INK,
  'chart-1': '#7DB2FF',
  'chart-2': '#FF8F75',
  'chart-3': '#55CC92',
  'chart-4': '#C99BEA',
  'chart-5': '#F0AE55',
  'chart-6': '#4CC5D2',
  'chart-7': '#F58ABF',
  'chart-8': '#A8B1B5',
};

/** Full-bleed coloured bands. Fixed in both modes; each re-declares what sits on the colour. */
function lineBand(background: string, raised: string, border: string, soft: string): Partial<MarketingColors> {
  return {
    background,
    foreground: PAPER,
    card: raised,
    'card-foreground': PAPER,
    muted: raised,
    'muted-foreground': soft,
    border,
    input: soft,
    ring: PAPER,
    primary: PAPER,
    'primary-foreground': INK,
    success: PAPER,
    warning: SIGNAL,
    'family-data': PAPER,
  };
}

export const marketingBands = {
  signal: {
    ...marketingLight,
    background: SIGNAL,
    card: '#FFDB5C',
    muted: '#FFDB5C',
    'muted-foreground': '#443B12',
    border: '#B38C00',
    input: '#6B5710',
    'family-data': INK,
  },
  lineage: lineBand('#0A57C2', '#08469D', '#4A86DB', '#DCE9FB'),
  embed: lineBand('#C8321A', '#A32612', '#E27A67', '#FFE9E4'),
  gitql: lineBand('#0A7346', '#075A36', '#4DA27B', '#DDF3E8'),
} as const satisfies Record<string, Partial<MarketingColors>>;

export type MarketingBand = keyof typeof marketingBands;

export const marketingFonts = {
  sans: 'var(--font-hyperlegible, "Atkinson Hyperlegible Next"), ui-sans-serif, system-ui, sans-serif',
  mono: 'var(--font-hyperlegible-mono, "Atkinson Hyperlegible Mono"), ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  display: 'var(--font-hyperlegible, "Atkinson Hyperlegible Next"), ui-sans-serif, system-ui, sans-serif',
} as const;

export const marketingType = {
  display: { size: 'clamp(2.75rem, 6.4vw, 5.75rem)', lineHeight: '0.98', tracking: '-0.035em', weight: '700' },
  h1: { size: 'clamp(2rem, 3.8vw, 3.25rem)', lineHeight: '1.06', tracking: '-0.028em', weight: '700' },
  h2: { size: '1.625rem', lineHeight: '1.2', tracking: '-0.015em', weight: '700' },
  h3: { size: '1.25rem', lineHeight: '1.3', tracking: '-0.01em', weight: '650' },
  body: { size: '1.0625rem', lineHeight: '1.55', tracking: '0em', weight: '400' },
  small: { size: '0.9375rem', lineHeight: '1.5', tracking: '0em', weight: '400' },
  caption: { size: '0.8125rem', lineHeight: '1.45', tracking: '0em', weight: '400' },
} as const;
