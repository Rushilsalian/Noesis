import { describe, expect, it } from 'vitest';
import { HOVER_LABEL_GAP_PX, hoverAnchor } from './components/hover-label';

describe('hoverAnchor', () => {
  it('centres the label above the node in container coordinates', () => {
    const a = hoverAnchor({ left: 300, top: 220, width: 40 }, { left: 100, top: 50 });
    expect(a).toEqual({ x: 220, y: 170 - HOVER_LABEL_GAP_PX });
  });

  it('rounds to whole pixels so the label text stays crisp', () => {
    const a = hoverAnchor({ left: 10.4, top: 20.6, width: 3.3 }, { left: 0, top: 0 });
    expect(Number.isInteger(a.x)).toBe(true);
    expect(Number.isInteger(a.y)).toBe(true);
  });
});
