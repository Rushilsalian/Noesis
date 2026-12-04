type Ring = number[][];

function ringArea(ring: Ring): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const p = ring[i] as number[];
    const q = ring[i + 1] as number[];
    a += (p[0] as number) * (q[1] as number) - (q[0] as number) * (p[1] as number);
  }
  return a / 2;
}

/**
 * Area-weighted centroid of the largest polygon's outer ring, used as the label point for the
 * aggregate circle. Returns null for empty geometry.
 */
export function labelPoint(multi: number[][][][]): [number, number] | null {
  let best: Ring | null = null;
  let bestArea = 0;
  for (const poly of multi) {
    const outer = poly[0];
    if (!outer || outer.length < 4) continue;
    const area = Math.abs(ringArea(outer));
    if (area > bestArea) {
      best = outer;
      bestArea = area;
    }
  }
  if (!best || bestArea === 0) return null;
  const signed = ringArea(best);
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < best.length - 1; i += 1) {
    const p = best[i] as number[];
    const q = best[i + 1] as number[];
    const cross = (p[0] as number) * (q[1] as number) - (q[0] as number) * (p[1] as number);
    cx += ((p[0] as number) + (q[0] as number)) * cross;
    cy += ((p[1] as number) + (q[1] as number)) * cross;
  }
  return [cx / (6 * signed), cy / (6 * signed)];
}

export type Bounds = [[number, number], [number, number]];

export function boundsOf(features: readonly { geometry: { coordinates: number[][][][] } }[]): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const f of features) {
    for (const poly of f.geometry.coordinates) {
      for (const ring of poly) {
        for (const pt of ring) {
          const x = pt[0] as number;
          const y = pt[1] as number;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  return Number.isFinite(minX) ? [[minX, minY], [maxX, maxY]] : null;
}

/** Circle radius in px: area proportional to the count, clamped. */
export function circleRadius(count: number, maxCount: number): number {
  if (count <= 0 || maxCount <= 0) return 0;
  return 4 + 22 * Math.sqrt(count / maxCount);
}
