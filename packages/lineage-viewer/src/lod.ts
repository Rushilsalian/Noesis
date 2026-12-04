import { useViewportStore } from '@xyflow/react';

/** Below this zoom objects render as compact type-coloured blocks without text (spec 4.3). */
export const LOD_ZOOM = 0.6;
/** Minimum on-screen text size in px wherever text is shown. */
export const MIN_SCREEN_TEXT_PX = 11;
/** Base sizes (flow px) of the object node text at zoom 1. */
export const NAME_BASE_PX = 14;
export const SUBTEXT_BASE_PX = 12;
/** Interactive targets in nodes keep this on-screen size (WCAG 2.5.8). */
export const MIN_TARGET_PX = 24;

const STEPS_PER_UNIT = 20;

/** Rounds down to 1/20 so nodes re-render at most ~40 times across the whole zoom range. */
export function zoomStep(zoom: number): number {
  return Math.floor(zoom * STEPS_PER_UNIT + 1e-9) / STEPS_PER_UNIT;
}

export function isCompact(zoom: number): boolean {
  return zoom < LOD_ZOOM;
}

/** Font size (flow px) for the object name so it is at least 11 px on screen. */
export function nameFontPx(zoom: number): number {
  return Math.max(NAME_BASE_PX, Math.ceil((MIN_SCREEN_TEXT_PX / Math.max(zoom, LOD_ZOOM)) * 10) / 10);
}

/** The schema/type line only appears once its 12 px text reaches 11 px on screen. */
export function showSubtext(zoom: number): boolean {
  return SUBTEXT_BASE_PX * zoom >= MIN_SCREEN_TEXT_PX;
}

/** Scale that keeps an element at its base on-screen size when the viewport is zoomed out. */
export function counterScale(zoom: number): number {
  return zoom >= 1 ? 1 : 1 / Math.max(zoom, 0.02);
}

/** Current zoom, quantised (see zoomStep). Subscribing nodes re-render only when the step changes. */
export function useZoomStep(): number {
  return useViewportStore((s) => zoomStep(s.transform[2]));
}
