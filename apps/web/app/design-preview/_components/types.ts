import type { CSSProperties } from 'react';

/** Temporary design-preview types (Phase 4.5 step 3). Removed with the preview routes in step 4. */
export type Scheme = 'light' | 'dark';

export interface ColorTokens {
  background: string;
  foreground: string;
  surface: string;
  muted: string;
  mutedForeground: string;
  /** Decorative hairlines (cards, dividers). */
  border: string;
  /** Interactive boundaries (inputs, toggles); at least 3:1 against background and surface. */
  input: string;
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  ring: string;
  success: string;
  warning: string;
  danger: string;
  mapWater: string;
  mapLand: string;
  mapRoad: string;
  mapLabel: string;
}

type Palette8 = readonly [string, string, string, string, string, string, string, string];
type Ramp7 = readonly [string, string, string, string, string, string, string];

interface ShadowSet {
  sm: string;
  md: string;
  lg: string;
}

export interface DirectionTokens {
  slug: string;
  name: string;
  tagline: string;
  color: Record<Scheme, ColorTokens>;
  viz: {
    categorical: Record<Scheme, Palette8>;
    sequential: Record<Scheme, Ramp7>;
    diverging: Record<Scheme, Ramp7>;
  };
  shadow: Record<Scheme, ShadowSet>;
  radius: { sm: number; md: number; lg: number; xl: number };
  motion: { fast: number; base: number; slow: number; ease: string; emphasis: string };
  type: {
    displayWeight: number;
    displayTracking: string;
    headingWeight: number;
    lineHeight: number;
    scale: { display: number; h1: number; h2: number; h3: number; body: number; small: number; caption: number };
  };
  flavour: {
    backdrop: 'grid' | 'contour' | 'glow';
    heroAlign: 'left' | 'center';
    card: 'outline' | 'paper' | 'elevated';
    nodeShape: 'rect' | 'rounded' | 'pill';
    eyebrowCase: 'upper' | 'none';
  };
}

export function parseScheme(value: string | string[] | undefined): Scheme {
  return value === 'dark' ? 'dark' : 'light';
}

const kebab = (s: string): string => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

/** Scopes one direction + scheme to a wrapper as `--dp-*` custom properties. */
export function toCssVars(t: DirectionTokens, scheme: Scheme): CSSProperties {
  const vars: Record<string, string> = {};
  const c = t.color[scheme];
  for (const [k, v] of Object.entries(c)) vars[`--dp-${kebab(k)}`] = v;
  t.viz.categorical[scheme].forEach((v, i) => (vars[`--dp-cat-${i + 1}`] = v));
  t.viz.sequential[scheme].forEach((v, i) => (vars[`--dp-seq-${i + 1}`] = v));
  t.viz.diverging[scheme].forEach((v, i) => (vars[`--dp-div-${i + 1}`] = v));
  const sh = t.shadow[scheme];
  vars['--dp-shadow-sm'] = sh.sm;
  vars['--dp-shadow-md'] = sh.md;
  vars['--dp-shadow-lg'] = sh.lg;
  for (const [k, v] of Object.entries(t.radius)) vars[`--dp-radius-${k}`] = `${v}px`;
  vars['--dp-dur-fast'] = `${t.motion.fast}ms`;
  vars['--dp-dur-base'] = `${t.motion.base}ms`;
  vars['--dp-dur-slow'] = `${t.motion.slow}ms`;
  vars['--dp-ease'] = t.motion.ease;
  vars['--dp-ease-emphasis'] = t.motion.emphasis;
  for (const [k, v] of Object.entries(t.type.scale)) vars[`--dp-fs-${k}`] = `${v / 16}rem`;
  vars['--dp-display-weight'] = String(t.type.displayWeight);
  vars['--dp-display-tracking'] = t.type.displayTracking;
  vars['--dp-heading-weight'] = String(t.type.headingWeight);
  vars['--dp-line-height'] = String(t.type.lineHeight);
  vars.colorScheme = scheme;
  return vars as CSSProperties;
}
