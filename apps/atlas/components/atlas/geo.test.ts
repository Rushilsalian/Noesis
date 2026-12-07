import { describe, expect, it } from 'vitest';
import { boundsOf, circleRadius, labelPoint } from './geo';
import { SHAPES } from './__fixtures__/atlas-fixture';
import { rangeError, toAtlasFilters } from './filters';
import { shapesUrl, summaryUrl, trendsUrl, projectsUrl } from './api';
import { wrapLines } from './export-image';

describe('geo helpers', () => {
  it('finds the centroid of a square', () => {
    const f = SHAPES.features[0]!;
    const p = labelPoint(f.geometry.coordinates)!;
    expect(p[0]).toBeCloseTo(72.85, 6);
    expect(p[1]).toBeCloseTo(19.05, 6);
  });
  it('uses the largest polygon', () => {
    const small = [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]];
    const big = [[[10, 10], [20, 10], [20, 20], [10, 20], [10, 10]]];
    const p = labelPoint([small, big])!;
    expect(p[0]).toBeCloseTo(15);
  });
  it('returns null for empty geometry', () => {
    expect(labelPoint([])).toBeNull();
  });
  it('bounds all features', () => {
    const b = boundsOf(SHAPES.features)!;
    expect(b[0]).toEqual([72.8, 19.0]);
    expect(b[1][0]).toBeCloseTo(73.15, 9);
    expect(b[1][1]).toBeCloseTo(19.3, 9);
  });
  it('sizes circles by area and hides zero counts', () => {
    expect(circleRadius(0, 10)).toBe(0);
    expect(circleRadius(10, 10)).toBe(26);
    expect(circleRadius(2.5, 10)).toBeLessThan(circleRadius(10, 10));
  });
});

describe('filters and urls', () => {
  it('validates the month range', () => {
    expect(rangeError({ from: '2025-01', to: '2025-12' })).toBeNull();
    expect(rangeError({ from: '2025-12', to: '2025-01' })).toMatch(/before/);
    expect(rangeError({ from: '2000-01', to: '2026-01' })).toMatch(/120/);
    expect(rangeError({ from: '', to: '2026-01' })).toMatch(/Choose/);
  });
  it('omits statuses when none are chosen and sorts them otherwise', () => {
    expect(toAtlasFilters({ from: '2025-01', to: '2025-02', statuses: [] })).toEqual({ from: '2025-01', to: '2025-02' });
    expect(toAtlasFilters({ from: '2025-01', to: '2025-02', statuses: ['b', 'a'] }).statuses).toEqual(['a', 'b']);
  });
  it('builds the documented routes', () => {
    const f = { from: '2025-01', to: '2025-02', statuses: ['Registered'] };
    expect(shapesUrl('w')).toBe('/api/v1/atlas/micromarkets?workspaceId=w');
    expect(shapesUrl('w', 'BLR')).toBe('/api/v1/atlas/micromarkets?workspaceId=w&city=BLR');
    expect(summaryUrl('w', f)).toBe('/api/v1/atlas/micromarkets/summary?workspaceId=w&from=2025-01&to=2025-02&statuses=Registered');
    expect(trendsUrl('w', ['a', 'b'], f)).toContain('ids=a%2Cb');
    expect(projectsUrl('w', 'x', f, 'cur')).toContain('/micromarkets/x/projects?');
    expect(projectsUrl('w', 'x', f, 'cur')).toContain('after=cur');
  });
  it('wraps footer text to the given width', () => {
    const lines = wrapLines('aaa bbb ccc ddd', 7, (s) => s.length);
    expect(lines).toEqual(['aaa bbb', 'ccc ddd']);
  });
});
