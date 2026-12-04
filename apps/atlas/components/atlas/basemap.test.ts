import type { StyleSpecification } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { atlasTransform, recolourStyle, SRC, type BasemapPalette, type OverlayPalette } from './basemap';

const base: BasemapPalette = { land: 'L', water: 'W', road: 'R', label: 'T', halo: 'H', contour: 'C', boundary: 'B' };
const overlay: OverlayPalette = { classes: ['a', 'b', 'c', 'd', 'e', 'f'], boundary: 'B', selected: 'S', compare: 'P', circle: 'X', circleStroke: 'Y', fillOpacity: 0.72 };
const style = {
  version: 8,
  sources: { openmaptiles: { type: 'vector', url: 'x' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
    { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', paint: { 'fill-color': '#00f' } },
    { id: 'road_minor', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-color': '#fff' } },
    { id: 'poi_r1', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', paint: {} },
    { id: 'label_city', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place', paint: { 'text-color': '#000' } },
  ],
} as unknown as StyleSpecification;

describe('basemap', () => {
  it('recolours land, water, roads and labels from the palette without mutating the input', () => {
    const out = recolourStyle(style, base);
    const by = (id: string) => out.layers.find((l) => l.id === id) as { paint: Record<string, unknown>; layout?: Record<string, unknown> };
    expect(by('background').paint['background-color']).toBe('L');
    expect(by('water').paint['fill-color']).toBe('W');
    expect(by('road_minor').paint['line-color']).toBe('R');
    expect(by('label_city').paint['text-color']).toBe('T');
    expect(by('label_city').paint['text-halo-color']).toBe('H');
    expect(by('poi_r1').layout?.visibility).toBe('none');
    expect((style.layers[0] as { paint: Record<string, unknown> }).paint['background-color']).toBe('#fff');
  });

  it('adds the Atlas layers below the first label and carries data over a style switch', () => {
    const data = { type: 'FeatureCollection', features: [{ type: 'Feature' }] };
    const previous = { version: 8, sources: { [SRC]: { type: 'geojson', data } }, layers: [] } as unknown as StyleSpecification;
    const out = atlasTransform(base, overlay)(previous, style);
    const ids = out.layers.map((l) => l.id);
    expect(ids.indexOf('atlas-fill')).toBeLessThan(ids.indexOf('label_city'));
    expect(ids.indexOf('atlas-fill')).toBeGreaterThan(ids.indexOf('road_minor'));
    expect(ids[ids.length - 1]).toBe('atlas-circles');
    expect((out.sources[SRC] as { data: unknown }).data).toBe(data);
  });
});
