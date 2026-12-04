import type { Rect } from '@xyflow/react';
import { colors } from '@noesis/ui/tokens';

const MAX_DIMENSION = 4096;
const PADDING = 32;

export interface ExportGeometry {
  width: number;
  height: number;
  zoom: number;
  x: number;
  y: number;
}

/** Image size and viewport transform that fit `bounds` (flow coordinates) into a capped bitmap. */
export function exportGeometry(bounds: Rect): ExportGeometry {
  const contentW = Math.max(bounds.width, 1);
  const contentH = Math.max(bounds.height, 1);
  const zoom = Math.min(2, (MAX_DIMENSION - PADDING * 2) / Math.max(contentW, contentH));
  const width = Math.max(64, Math.ceil(contentW * zoom + PADDING * 2));
  const height = Math.max(64, Math.ceil(contentH * zoom + PADDING * 2));
  return {
    width,
    height,
    zoom,
    x: PADDING - bounds.x * zoom,
    y: PADDING - bounds.y * zoom,
  };
}

/**
 * Opaque background for the exported bitmap: the live `--background` value (so the class-based
 * theme is honoured), else the token for the OS scheme.
 */
export function exportBackground(read: () => { live: string; dark: boolean }): string {
  const { live, dark } = read();
  return live.trim() !== '' ? live.trim() : dark ? colors.dark.background : colors.light.background;
}

export type ExportFormat = 'png' | 'svg';

/**
 * Renders the flow viewport (current view: filters, expanded clusters, focus) to PNG or SVG and
 * triggers a download. Fonts are not embedded (no network access is needed or attempted).
 */
export async function exportViewport(
  viewportEl: HTMLElement,
  bounds: Rect,
  format: ExportFormat,
  fileBase: string,
): Promise<void> {
  const { toPng, toSvg } = await import('html-to-image');
  const geo = exportGeometry(bounds);
  const backgroundColor = exportBackground(() => ({
    live: getComputedStyle(document.documentElement).getPropertyValue('--background'),
    dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
  }));
  const options = {
    backgroundColor,
    width: geo.width,
    height: geo.height,
    skipFonts: true,
    cacheBust: false,
    style: {
      width: `${geo.width}px`,
      height: `${geo.height}px`,
      transform: `translate(${geo.x}px, ${geo.y}px) scale(${geo.zoom})`,
    },
  };
  const url = format === 'png' ? await toPng(viewportEl, options) : await toSvg(viewportEl, options);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileBase}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
