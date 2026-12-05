import { ATLAS_CITY_META, type AtlasCity } from '@noesis/shared';
import { z } from 'zod';

/**
 * Local structural validation of the boundary file before any database call. This is a
 * dependency-free pre-check (rings closed and simple, city bounds, 5-6 decimals, unique slugs,
 * no vertex of one micro-market strictly inside another, no proper edge crossings between
 * micro-markets). The authoritative checks are the build step (shapely) and the RPC, which
 * rejects invalid input and overlap area > 1e-8 sq deg inside one transaction.
 */
export const MMR_BOUNDS = ATLAS_CITY_META.MMR.envelope;

const Position = z.tuple([z.number().finite(), z.number().finite()]).rest(z.never());
const Ring = z.array(Position).min(4);
const Polygon = z.array(Ring).min(1);

const Feature = z.object({
  type: z.literal('Feature'),
  properties: z.object({
    slug: z.string().regex(/^[a-z0-9-]{2,64}$/),
    name: z.string().min(1).max(80),
    district: z.string().min(1).max(60),
  }),
  geometry: z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(Polygon).min(1) }),
});

export const BoundaryFile = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(Feature).min(1).max(200),
});
export type BoundaryFile = z.infer<typeof BoundaryFile>;
export type BoundaryFeature = z.infer<typeof Feature>;

type Pt = readonly [number, number];

export interface BoundaryReport {
  count: number;
  errors: string[];
}

function decimals(n: number): number {
  const s = String(n);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}

function ringArea2(r: readonly Pt[]): number {
  let a = 0;
  for (let i = 0; i + 1 < r.length; i += 1) {
    const p = r[i] as Pt;
    const q = r[i + 1] as Pt;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a;
}

function segIntersectProper(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const o1 = o(a, b, c);
  const o2 = o(a, b, d);
  const o3 = o(c, d, a);
  const o4 = o(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

function bbox(rings: readonly (readonly Pt[])[]): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rings) {
    for (const p of r) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
  }
  return [x0, y0, x1, y1];
}

/** Ray casting; points on the boundary are treated as outside (shared borders are legal). */
function strictlyInside(pt: Pt, ring: readonly Pt[]): boolean {
  const eps = 1e-9;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i] as Pt;
    const b = ring[j] as Pt;
    // On the segment => boundary.
    const cross = (b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]);
    if (
      Math.abs(cross) < eps &&
      pt[0] >= Math.min(a[0], b[0]) - eps &&
      pt[0] <= Math.max(a[0], b[0]) + eps &&
      pt[1] >= Math.min(a[1], b[1]) - eps &&
      pt[1] <= Math.max(a[1], b[1]) + eps
    ) {
      return false;
    }
    if (a[1] > pt[1] !== b[1] > pt[1] && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

function ringSelfIntersects(r: readonly Pt[]): boolean {
  const n = r.length - 1;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      if (segIntersectProper(r[i] as Pt, r[i + 1] as Pt, r[j] as Pt, r[j + 1] as Pt)) return true;
    }
  }
  return false;
}

export function validateBoundaries(
  input: unknown,
  opts: { minCount: number; maxDecimals?: number; city?: AtlasCity },
): BoundaryReport {
  const city: AtlasCity = opts.city ?? 'MMR';
  const bounds = ATLAS_CITY_META[city].envelope;
  const errors: string[] = [];
  const parsed = BoundaryFile.safeParse(input);
  if (!parsed.success) {
    return { count: 0, errors: [`schema: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`] };
  }
  const feats = parsed.data.features;
  if (feats.length < opts.minCount) errors.push(`count ${feats.length} < ${opts.minCount}`);
  const maxDec = opts.maxDecimals ?? 6;

  const slugs = new Set<string>();
  const outer: { slug: string; polys: Pt[][][]; box: [number, number, number, number] }[] = [];
  for (const f of feats) {
    const slug = f.properties.slug;
    if (slugs.has(slug)) errors.push(`${slug}: duplicate slug`);
    slugs.add(slug);
    const polys = f.geometry.coordinates as unknown as Pt[][][];
    for (const poly of polys) {
      poly.forEach((ring, ri) => {
        const first = ring[0] as Pt;
        const last = ring[ring.length - 1] as Pt;
        if (first[0] !== last[0] || first[1] !== last[1]) errors.push(`${slug}: ring not closed`);
        for (const p of ring) {
          if (p[0] < bounds.minLon || p[0] > bounds.maxLon || p[1] < bounds.minLat || p[1] > bounds.maxLat) {
            errors.push(`${slug}: coordinate outside ${city} bounds (lon/lat swapped?)`);
            break;
          }
          if (decimals(p[0]) > maxDec || decimals(p[1]) > maxDec) {
            errors.push(`${slug}: more than ${maxDec} decimals`);
            break;
          }
        }
        const a2 = ringArea2(ring);
        if (a2 === 0) errors.push(`${slug}: zero-area ring`);
        // GeoJSON RFC 7946: exterior counter-clockwise, holes clockwise.
        if (ri === 0 && a2 < 0) errors.push(`${slug}: exterior ring is clockwise`);
        if (ri > 0 && a2 > 0) errors.push(`${slug}: hole ring is counter-clockwise`);
        if (ringSelfIntersects(ring)) errors.push(`${slug}: ring self-intersects`);
      });
    }
    outer.push({ slug, polys, box: bbox(polys.flatMap((p) => p.slice(0, 1))) });
  }

  for (let i = 0; i < outer.length; i += 1) {
    for (let j = i + 1; j < outer.length; j += 1) {
      const a = outer[i];
      const b = outer[j];
      if (!a || !b) continue;
      if (a.box[2] < b.box[0] || b.box[2] < a.box[0] || a.box[3] < b.box[1] || b.box[3] < a.box[1]) continue;
      if (pairOverlaps(a.polys, b.polys)) errors.push(`${a.slug} / ${b.slug}: overlap`);
    }
  }
  return { count: feats.length, errors: [...new Set(errors)] };
}

function pairOverlaps(a: Pt[][][], b: Pt[][][]): boolean {
  for (const pa of a) {
    for (const pb of b) {
      const ea = pa[0] as Pt[];
      const eb = pb[0] as Pt[];
      for (let i = 0; i + 1 < ea.length; i += 1) {
        for (let j = 0; j + 1 < eb.length; j += 1) {
          if (segIntersectProper(ea[i] as Pt, ea[i + 1] as Pt, eb[j] as Pt, eb[j + 1] as Pt)) return true;
        }
      }
      // Sample vertices (midpoint of each edge is more robust than vertices on shared borders).
      for (let i = 0; i + 1 < ea.length; i += 1) {
        const m: Pt = [((ea[i] as Pt)[0] + (ea[i + 1] as Pt)[0]) / 2, ((ea[i] as Pt)[1] + (ea[i + 1] as Pt)[1]) / 2];
        if (strictlyInside(m, eb) && !inHole(m, pb)) return true;
      }
      for (let j = 0; j + 1 < eb.length; j += 1) {
        const m: Pt = [((eb[j] as Pt)[0] + (eb[j + 1] as Pt)[0]) / 2, ((eb[j] as Pt)[1] + (eb[j + 1] as Pt)[1]) / 2];
        if (strictlyInside(m, ea) && !inHole(m, pa)) return true;
      }
    }
  }
  return false;
}

function inHole(pt: Pt, poly: readonly (readonly Pt[])[]): boolean {
  return poly.slice(1).some((h) => strictlyInside(pt, h));
}
