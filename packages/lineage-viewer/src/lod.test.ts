import { describe, expect, it } from 'vitest';
import {
  LOD_ZOOM,
  MIN_SCREEN_TEXT_PX,
  MIN_TARGET_PX,
  counterScale,
  isCompact,
  nameFontPx,
  showSubtext,
  zoomStep,
} from './lod';

describe('level of detail', () => {
  it('quantises zoom downwards without float drift', () => {
    expect(zoomStep(0.6)).toBe(0.6);
    expect(zoomStep(0.649)).toBe(0.6);
    expect(zoomStep(0.0399)).toBe(0.0);
    expect(zoomStep(2)).toBe(2);
  });

  it('switches to compact blocks below zoom 0.6', () => {
    expect(isCompact(zoomStep(0.59))).toBe(true);
    expect(isCompact(zoomStep(0.6))).toBe(false);
    expect(LOD_ZOOM).toBe(0.6);
  });

  it('keeps names at least 11 px on screen for every zoom where they are shown', () => {
    for (let z = LOD_ZOOM; z <= 2; z += 0.05) {
      const step = zoomStep(z);
      expect(nameFontPx(step) * z).toBeGreaterThanOrEqual(MIN_SCREEN_TEXT_PX - 1e-6);
    }
  });

  it('shows the 12 px subtext only when it is at least 11 px on screen', () => {
    expect(showSubtext(0.9)).toBe(false);
    expect(showSubtext(0.95)).toBe(true);
    for (let z = LOD_ZOOM; z <= 2; z += 0.05) {
      if (showSubtext(zoomStep(z))) expect(12 * z).toBeGreaterThanOrEqual(MIN_SCREEN_TEXT_PX - 1e-6);
    }
  });

  it('counter-scales so a 24 px control stays 24 px on screen', () => {
    for (const z of [0.6, 0.75, 0.9, 1, 1.5]) {
      expect(MIN_TARGET_PX * counterScale(z) * z).toBeGreaterThanOrEqual(MIN_TARGET_PX - 1e-6);
    }
    expect(counterScale(1.5)).toBe(1);
  });
});
