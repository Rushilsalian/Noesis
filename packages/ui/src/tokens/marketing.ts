/**
 * Marketing theme ("Control room", docs/design/direction-control-room.md): apps/main-site only.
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
  background: '#090B0D',
  foreground: '#E9EDEE',
  surface: '#111517',
  card: '#111517',
  'card-foreground': '#E9EDEE',
  popover: '#111517',
  'popover-foreground': '#E9EDEE',
  muted: '#15191C',
  'muted-foreground': '#9DA7AC',
  border: '#262C30',
  input: '#6B767C',
  ring: SIGNAL,
  primary: SIGNAL,
  'primary-foreground': INK,
  secondary: '#15191C',
  'secondary-foreground': '#E9EDEE',
  accent: '#1C2125',
  'accent-foreground': '#E9EDEE',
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

/** Product bands: near-black in both modes, with the line colour as the only accent. */
function lineBand(line: string, background: string, raised: string, border: string): MarketingColors {
  return {
    ...marketingDark,
    background,
    surface: raised,
    card: raised,
    popover: raised,
    muted: raised,
    border,
    ring: line,
    primary: line,
  };
}

export const marketingBands = {
  lineage: lineBand(marketingDark['line-lineage'], '#090E16', '#0F1724', '#20304A'),
  embed: lineBand(marketingDark['line-embed'], '#120B09', '#1D1310', '#432A23'),
  gitql: lineBand(marketingDark['line-gitql'], '#08100C', '#0E1A14', '#1D3A2B'),
} as const satisfies Record<string, MarketingColors>;

export type MarketingBand = keyof typeof marketingBands;

export const marketingFonts = {
  sans: 'var(--font-hyperlegible, "Atkinson Hyperlegible Next"), ui-sans-serif, system-ui, sans-serif',
  mono: 'var(--font-hyperlegible-mono, "Atkinson Hyperlegible Mono"), ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  display: 'var(--font-hyperlegible, "Atkinson Hyperlegible Next"), ui-sans-serif, system-ui, sans-serif',
} as const;

export const marketingType = {
  display: { size: 'clamp(2.375rem, 4.6vw, 4rem)', lineHeight: '1.02', tracking: '-0.032em', weight: '600' },
  h1: { size: 'clamp(1.75rem, 2.7vw, 2.375rem)', lineHeight: '1.12', tracking: '-0.022em', weight: '600' },
  h2: { size: '1.375rem', lineHeight: '1.25', tracking: '-0.012em', weight: '600' },
  h3: { size: '1.0625rem', lineHeight: '1.35', tracking: '-0.005em', weight: '600' },
  body: { size: '1rem', lineHeight: '1.55', tracking: '0em', weight: '400' },
  small: { size: '0.875rem', lineHeight: '1.5', tracking: '0em', weight: '400' },
  caption: { size: '0.8125rem', lineHeight: '1.45', tracking: '0em', weight: '400' },
} as const;
