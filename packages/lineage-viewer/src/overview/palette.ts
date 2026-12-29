import type { LineageNodeType } from '@noesis/shared';

/**
 * Sigma needs concrete colours, so the overview reads the viewer's CSS tokens at runtime (they
 * change with the light and dark theme). No colour literal lives in this file.
 */
export interface OverviewPalette {
  /** Fill colour per object type. */
  types: Record<LineageNodeType, string>;
  edge: string;
  edgeActive: string;
  dim: string;
  label: string;
  surface: string;
  border: string;
  selected: string;
}

/** Token (CSS custom property) behind each palette slot; the type slots match the React Flow legend. */
export const PALETTE_TOKENS = {
  table: '--chart-1',
  view: '--chart-3',
  procedure: '--chart-2',
  function: '--chart-5',
  trigger: '--chart-4',
  script: '--chart-6',
  external: '--muted-foreground',
  edge: '--muted-foreground',
  edgeActive: '--primary',
  dim: '--border',
  label: '--foreground',
  surface: '--card',
  border: '--border',
  selected: '--primary',
} as const;

export type PaletteToken = (typeof PALETTE_TOKENS)[keyof typeof PALETTE_TOKENS];

/** Returns a computed CSS colour (in rgb form) for a token. */
export type TokenResolver = (token: PaletteToken) => string;

export function resolvePalette(resolve: TokenResolver): OverviewPalette {
  const t = PALETTE_TOKENS;
  return {
    types: {
      table: resolve(t.table),
      view: resolve(t.view),
      procedure: resolve(t.procedure),
      function: resolve(t.function),
      trigger: resolve(t.trigger),
      script: resolve(t.script),
      external: resolve(t.external),
    },
    edge: resolve(t.edge),
    edgeActive: resolve(t.edgeActive),
    dim: resolve(t.dim),
    label: resolve(t.label),
    surface: resolve(t.surface),
    border: resolve(t.border),
    selected: resolve(t.selected),
  };
}

const RGB = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i;

/** `rgb(r, g, b)` for a computed colour string, or null when it is not in rgb form. */
export function normaliseRgb(computed: string): string | null {
  const match = RGB.exec(computed.trim());
  if (!match) return null;
  const channel = (value: string | undefined): number => Math.max(0, Math.min(255, Math.round(Number(value))));
  return `rgb(${channel(match[1])}, ${channel(match[2])}, ${channel(match[3])})`;
}

/** Resolves tokens through the browser: a probe element takes the colour, the browser computes it. */
export function domTokenResolver(root: HTMLElement): TokenResolver & { dispose(): void } {
  const probe = document.createElement('span');
  probe.style.display = 'none';
  root.appendChild(probe);
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const resolver: TokenResolver = (token) => {
    probe.style.color = `var(${token})`;
    const computed = getComputedStyle(probe).color;
    const direct = normaliseRgb(computed);
    if (direct) return direct;
    // Modern colour syntax (oklch, color-mix, ...): let canvas convert it to sRGB.
    if (ctx) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = computed;
      ctx.fillRect(0, 0, 1, 1);
      const px = ctx.getImageData(0, 0, 1, 1).data;
      return `rgb(${px[0]}, ${px[1]}, ${px[2]})`;
    }
    return computed;
  };
  return Object.assign(resolver, { dispose: () => probe.remove() });
}

/**
 * `rgb(r, g, b)` of `rgb` drawn over `backdrop` with the given opacity. Sigma blends premultiplied
 * colours, so a translucent grey would be added to the background and come out white.
 */
export function mixRgb(rgb: string, backdrop: string, opacity: number): string {
  const over = RGB.exec(rgb);
  const under = RGB.exec(backdrop);
  if (!over || !under) return rgb;
  const a = Math.max(0, Math.min(1, opacity));
  const channel = (i: number): number => Math.round(Number(over[i]) * a + Number(under[i]) * (1 - a));
  return `rgb(${channel(1)}, ${channel(2)}, ${channel(3)})`;
}
