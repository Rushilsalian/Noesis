import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

/** Warm basemap colours (the Cartograph `--map-*` tokens, resolved for the current scheme). */
export interface BasemapPalette {
  land: string;
  water: string;
  road: string;
  label: string;
  halo: string;
  contour: string;
  boundary: string;
}

/** Colours of the Atlas layers drawn over the basemap. */
export interface OverlayPalette {
  /** Class 0 (zero) first, then the quantile classes. Resolved `--seq-2..7`. */
  classes: readonly string[];
  boundary: string;
  selected: string;
  compare: string;
  circle: string;
  circleStroke: string;
  fillOpacity: number;
}

export const SRC = 'atlas-mm';
export const SRC_POINTS = 'atlas-mm-points';
export const HATCH = 'atlas-hatch';

const EMPTY = { type: 'FeatureCollection', features: [] } as const;

/** Layers dropped from the OpenFreeMap "liberty" style: they add clutter and tile work under a choropleth. */
const HIDDEN = /^(natural_earth|poi_|airport|highway-shield|road_shield|road_one_way)|^park_outline$/;

type Paint = Record<string, unknown>;

function paintOf(layer: LayerSpecification): Paint {
  const l = layer as { paint?: Paint };
  l.paint ??= {};
  return l.paint;
}

function recolourLayer(layer: LayerSpecification, p: BasemapPalette): LayerSpecification {
  const id = layer.id;
  if (HIDDEN.test(id)) {
    (layer as { layout?: Record<string, unknown> }).layout = { ...(layer.layout ?? {}), visibility: 'none' };
    return layer;
  }
  const paint = paintOf(layer);
  switch (layer.type) {
    case 'background':
      paint['background-color'] = p.land;
      break;
    case 'fill': {
      delete paint['fill-pattern'];
      delete paint['fill-outline-color'];
      delete paint['fill-translate'];
      paint['fill-color'] = id.startsWith('water')
        ? p.water
        : /^(building|aeroway)/.test(id)
          ? p.contour
          : id === 'road_area_pattern'
            ? p.road
            : p.land;
      break;
    }
    case 'fill-extrusion':
      paint['fill-extrusion-color'] = p.contour;
      break;
    case 'line': {
      delete paint['line-gradient'];
      paint['line-color'] = id.startsWith('waterway')
        ? p.water
        : id.startsWith('boundary')
          ? p.boundary
          : /casing|rail/.test(id)
            ? p.contour
            : p.road;
      if (id.startsWith('boundary')) paint['line-opacity'] = 0.55;
      break;
    }
    case 'symbol':
      paint['text-color'] = p.label;
      paint['text-halo-color'] = p.halo;
      paint['text-halo-width'] = 1.2;
      delete paint['icon-color'];
      break;
    default:
      break;
  }
  return layer;
}

/** Pure recolour of the OpenFreeMap style: land, water, roads, labels and halos come from tokens. */
export function recolourStyle(style: StyleSpecification, palette: BasemapPalette): StyleSpecification {
  const layers = (JSON.parse(JSON.stringify(style.layers)) as LayerSpecification[]).map((l) => recolourLayer(l, palette));
  return { ...style, layers };
}

/** `match` on the feature-state class (0 = zero, 1.. = quantile), transparent when unset. */
export function choroplethExpression(classes: readonly string[]): ExpressionSpecification {
  return ['match', ['coalesce', ['feature-state', 'cls'], -1], ...classes.flatMap((c, i) => [i, c]), 'transparent'] as unknown as ExpressionSpecification;
}

type GeoJsonSourceSpec = { type: 'geojson'; data?: unknown };

function carriedData(previous: StyleSpecification | undefined, id: string): unknown {
  const s = previous?.sources?.[id] as GeoJsonSourceSpec | undefined;
  return s?.type === 'geojson' && s.data !== undefined ? s.data : EMPTY;
}

/**
 * Adds the Atlas sources and layers to a style, below the first label. Data already in `previous`
 * (a style switch for dark mode) is carried over; feature state is re-applied by the map view.
 */
export function withAtlasLayers(style: StyleSpecification, o: OverlayPalette, previous?: StyleSpecification): StyleSpecification {
  const sources = {
    ...style.sources,
    [SRC]: { type: 'geojson', data: carriedData(previous, SRC), promoteId: 'id' },
    [SRC_POINTS]: { type: 'geojson', data: carriedData(previous, SRC_POINTS) },
  } as StyleSpecification['sources'];
  const feature = (key: string): ExpressionSpecification => ['boolean', ['feature-state', key], false];
  const overlay = [
    { id: 'atlas-fill', type: 'fill', source: SRC, paint: { 'fill-color': choroplethExpression(o.classes), 'fill-opacity': o.fillOpacity } },
    {
      id: 'atlas-hatch',
      type: 'fill',
      source: SRC,
      paint: { 'fill-pattern': HATCH, 'fill-opacity': ['case', feature('nodata'), 0.9, 0] },
    },
    {
      id: 'atlas-line',
      type: 'line',
      source: SRC,
      paint: {
        'line-color': ['case', feature('selected'), o.selected, feature('compare'), o.compare, o.boundary],
        'line-width': ['case', feature('selected'), 3.5, feature('compare'), 3, feature('hover'), 2.2, 0.9],
      },
    },
  ] as unknown as LayerSpecification[];
  const circles = {
    id: 'atlas-circles',
    type: 'circle',
    source: SRC_POINTS,
    paint: {
      'circle-radius': ['get', 'r'],
      'circle-color': o.circle,
      'circle-opacity': 0.28,
      'circle-stroke-color': o.circleStroke,
      'circle-stroke-width': 1.5,
    },
  } as unknown as LayerSpecification;
  const base = style.layers;
  const firstSymbol = base.findIndex((l) => l.type === 'symbol' && l.layout?.visibility !== 'none');
  const at = firstSymbol === -1 ? base.length : firstSymbol;
  return { ...style, sources, layers: [...base.slice(0, at), ...overlay, ...base.slice(at), circles] };
}

/** The `transformStyle` for `map.setStyle(STYLE_URL, { transformStyle })`. */
export function atlasTransform(base: BasemapPalette, overlay: OverlayPalette) {
  return (previous: StyleSpecification | undefined, next: StyleSpecification): StyleSpecification =>
    withAtlasLayers(recolourStyle(next, base), overlay, previous);
}
