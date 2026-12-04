import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvObjects, toCsv } from './csv';
import { validateBoundaries } from './geojson-check';

type Ring = [number, number][];
function sq(x: number, y: number, w = 0.01): Ring {
  const r = (n: number): number => Math.round(n * 1e6) / 1e6;
  return [[x, y], [r(x + w), y], [r(x + w), r(y + w)], [x, r(y + w)], [x, y]];
}
function feat(slug: string, ring: Ring) {
  return { type: 'Feature', properties: { slug, name: slug, district: 'Thane' }, geometry: { type: 'MultiPolygon', coordinates: [[ring]] } };
}
const fc = (...f: unknown[]) => ({ type: 'FeatureCollection', features: f });

describe('validateBoundaries', () => {
  it('accepts non-overlapping neighbours sharing an edge', () => {
    const r = validateBoundaries(fc(feat('aa', sq(72.9, 19.1)), feat('bb', sq(72.91, 19.1))), { minCount: 2 });
    expect(r.errors).toEqual([]);
  });
  it('rejects overlap (partial and full containment), duplicates, count, bounds', () => {
    expect(validateBoundaries(fc(feat('aa', sq(72.9, 19.1)), feat('bb', sq(72.905, 19.105))), { minCount: 2 }).errors.join()).toMatch(/overlap/);
    expect(validateBoundaries(fc(feat('aa', sq(72.9, 19.1, 0.02)), feat('bb', sq(72.905, 19.105, 0.005))), { minCount: 2 }).errors.join()).toMatch(/overlap/);
    expect(validateBoundaries(fc(feat('aa', sq(72.9, 19.1)), feat('aa', sq(72.95, 19.1))), { minCount: 2 }).errors.join()).toMatch(/duplicate/);
    expect(validateBoundaries(fc(feat('aa', sq(72.9, 19.1))), { minCount: 30 }).errors.join()).toMatch(/count 1 < 30/);
    expect(validateBoundaries(fc(feat('aa', sq(19.1, 72.9))), { minCount: 1 }).errors.join()).toMatch(/bounds/);
  });
  it('rejects open, clockwise, self-intersecting, over-precise and non-multipolygon input', () => {
    const open = sq(72.9, 19.1).slice(0, 4);
    expect(validateBoundaries(fc(feat('aa', open)), { minCount: 1 }).errors.join()).toMatch(/not closed/);
    expect(validateBoundaries(fc(feat('aa', [...sq(72.9, 19.1)].reverse())), { minCount: 1 }).errors.join()).toMatch(/clockwise/);
    const bow: Ring = [[72.9, 19.1], [72.91, 19.11], [72.91, 19.1], [72.9, 19.11], [72.9, 19.1]];
    expect(validateBoundaries(fc(feat('aa', bow)), { minCount: 1 }).errors.join()).toMatch(/self-intersects/);
    expect(validateBoundaries(fc(feat('aa', sq(72.9000001, 19.1))), { minCount: 1 }).errors.join()).toMatch(/decimals/);
    const poly = { ...feat('aa', sq(72.9, 19.1)), geometry: { type: 'Polygon', coordinates: [sq(72.9, 19.1)] } };
    expect(validateBoundaries(fc(poly), { minCount: 1 }).errors.join()).toMatch(/schema/);
  });
});

describe('csv', () => {
  it('parses quotes, CRLF and requires the exact header', () => {
    expect(parseCsv('a,b\r\n"x,1","y ""q"""\r\n')).toEqual([['a', 'b'], ['x,1', 'y "q"']]);
    expect(parseCsvObjects('kind,name\nlocality,Marol\n', ['kind', 'name'])).toEqual([{ kind: 'locality', name: 'Marol' }]);
    expect(() => parseCsvObjects('kind,nom\n', ['kind', 'name'])).toThrow('csv_bad_header');
    expect(parseCsvObjects('kind,name\n', ['kind', 'name'])).toEqual([]);
  });
  it('writes with escaping and neutralises formula prefixes', () => {
    expect(toCsv([['a', 'b,c'], ['=SUM(A1)', 3]])).toBe("a,\"b,c\"\n'=SUM(A1),3\n");
  });
});
