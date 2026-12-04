'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AttributionControl, NavigationControl, Popup, Map as MapLibreMap, type ExpressionSpecification, type GeoJSONSource, type LngLatLike } from 'maplibre-gl';
import type { MicromarketShapes, MicromarketSummary } from '@noesis/shared';
import { classify, CLASS_COLORS, type Classing } from './classing';
import { compositeWithFooter } from './export-image';
import { formatCount } from './format';
import { boundsOf, circleRadius, labelPoint } from './geo';
import { BOUNDARY_ATTRIBUTION, metricDef, metricOfRow, type MetricKey } from './metrics';

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

const SRC = 'atlas-mm';
const SRC_POINTS = 'atlas-mm-points';
const HATCH = 'atlas-hatch';

export interface MapHandle {
  /** Waits for idle, snapshots the canvas without keeping the drawing buffer, adds a footer. */
  exportPng(footerLines: readonly string[]): Promise<Blob>;
}

export interface MapViewProps {
  shapes: MicromarketShapes | null;
  summary: MicromarketSummary | null;
  metric: MetricKey;
  classing: Classing;
  selectedId: string | null;
  compareIds: readonly string[];
  onSelect: (id: string) => void;
  onHandle: (handle: MapHandle | null) => void;
}

function hatchImage(): ImageData | null {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 8;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-1, 9);
  ctx.lineTo(9, -1);
  ctx.moveTo(-1, 1);
  ctx.lineTo(1, -1);
  ctx.moveTo(7, 9);
  ctx.lineTo(9, 7);
  ctx.stroke();
  return ctx.getImageData(0, 0, 8, 8);
}

/** Popup content as DOM text nodes only: names come from data and are never parsed as markup. */
function popupContent(lines: readonly [string, string?][]): HTMLElement {
  const root = document.createElement('div');
  root.style.font = '13px system-ui, sans-serif';
  root.style.color = '#0f172a';
  lines.forEach(([text, weight], i) => {
    const p = document.createElement('div');
    if (weight === 'strong' || i === 0) p.style.fontWeight = '600';
    p.textContent = text;
    root.appendChild(p);
  });
  return root;
}

const fillColor = ['match', ['coalesce', ['feature-state', 'cls'], -1], ...CLASS_COLORS.flatMap((c, i) => [i, c]), 'rgba(0,0,0,0)'] as unknown as ExpressionSpecification;

export function MapView({ shapes, summary, metric, classing, selectedId, compareIds, onSelect, onHandle }: MapViewProps): ReactNode {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const fittedRef = useRef(false);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });
  const infoRef = useRef<{ names: Map<string, { name: string; district: string }>; values: Map<string, number>; metricLabel: string; totals: Map<string, number> }>({
    names: new Map(),
    values: new Map(),
    metricLabel: '',
    totals: new Map(),
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    setReady(false);
    setFailed(false);
    fittedRef.current = false;
    const narrow = window.matchMedia('(max-width: 767px)').matches;
    const map = new MapLibreMap({
      container: host,
      style: STYLE_URL,
      center: [72.95, 19.1],
      zoom: 8.6,
      attributionControl: false,
      cooperativeGestures: narrow,
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(
      new AttributionControl({
        compact: false,
        customAttribution: [
          '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">&copy; OpenStreetMap contributors</a>',
          '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>',
          BOUNDARY_ATTRIBUTION,
        ],
      }),
      'bottom-right',
    );
    const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 12, maxWidth: '260px' });
    let hoverId: string | null = null;

    map.on('error', (e) => {
      if (!map.isStyleLoaded() && !map.getSource(SRC)) {
        void e;
        setFailed(true);
      }
    });

    map.on('load', () => {
      const hatch = hatchImage();
      if (hatch && !map.hasImage(HATCH)) map.addImage(HATCH, hatch, { pixelRatio: 1 });
      const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
      map.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, promoteId: 'id' });
      map.addSource(SRC_POINTS, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer(
        { id: 'atlas-fill', type: 'fill', source: SRC, paint: { 'fill-color': fillColor, 'fill-opacity': 0.72 } },
        firstSymbol,
      );
      map.addLayer(
        {
          id: 'atlas-hatch',
          type: 'fill',
          source: SRC,
          paint: { 'fill-pattern': HATCH, 'fill-opacity': ['case', ['boolean', ['feature-state', 'nodata'], false], 0.9, 0] },
        },
        firstSymbol,
      );
      map.addLayer(
        {
          id: 'atlas-line',
          type: 'line',
          source: SRC,
          paint: {
            'line-color': ['case', ['boolean', ['feature-state', 'selected'], false], '#0f172a', ['boolean', ['feature-state', 'compare'], false], '#7c3aed', '#334155'],
            'line-width': ['case', ['boolean', ['feature-state', 'selected'], false], 3.5, ['boolean', ['feature-state', 'compare'], false], 3, ['boolean', ['feature-state', 'hover'], false], 2.2, 0.9],
          },
        },
        firstSymbol,
      );
      map.addLayer({
        id: 'atlas-circles',
        type: 'circle',
        source: SRC_POINTS,
        paint: {
          'circle-radius': ['get', 'r'],
          'circle-color': '#0f172a',
          'circle-opacity': 0.28,
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
      });

      const setHover = (id: string | null): void => {
        if (hoverId && hoverId !== id) map.setFeatureState({ source: SRC, id: hoverId }, { hover: false });
        if (id) map.setFeatureState({ source: SRC, id }, { hover: true });
        hoverId = id;
      };
      const show = (id: string, lngLat: LngLatLike, aggregate: boolean): void => {
        const info = infoRef.current;
        const meta = info.names.get(id);
        if (!meta) return;
        const v = info.values.get(id);
        const lines: [string, string?][] = [[meta.name], [meta.district]];
        if (aggregate) {
          lines.push([`${formatCount(info.totals.get(id) ?? 0)} projects (aggregate count for this micro-market)`]);
        } else {
          lines.push([v === undefined ? `${info.metricLabel}: no data` : `${info.metricLabel}: ${formatCount(v)}`]);
        }
        popup.setLngLat(lngLat).setDOMContent(popupContent(lines)).addTo(map);
      };
      map.on('mousemove', 'atlas-fill', (e) => {
        const id = e.features?.[0]?.id;
        if (typeof id !== 'string') return;
        map.getCanvas().style.cursor = 'pointer';
        setHover(id);
        show(id, e.lngLat, false);
      });
      map.on('mouseleave', 'atlas-fill', () => {
        map.getCanvas().style.cursor = '';
        setHover(null);
        popup.remove();
      });
      map.on('mousemove', 'atlas-circles', (e) => {
        const id = e.features?.[0]?.properties?.['id'];
        if (typeof id !== 'string') return;
        map.getCanvas().style.cursor = 'pointer';
        show(id, e.lngLat, true);
      });
      map.on('mouseleave', 'atlas-circles', () => {
        map.getCanvas().style.cursor = '';
        popup.remove();
      });
      map.on('click', 'atlas-fill', (e) => {
        const id = e.features?.[0]?.id;
        if (typeof id === 'string') onSelectRef.current(id);
      });
      map.on('click', 'atlas-circles', (e) => {
        const id = e.features?.[0]?.properties?.['id'];
        if (typeof id === 'string') onSelectRef.current(id);
      });
      setReady(true);
    });

    onHandle({
      exportPng: async (footerLines) => {
        if (!map.loaded() || map.isMoving()) await new Promise<void>((r) => map.once('idle', () => r()));
        // Without preserveDrawingBuffer the canvas is blank after the frame. Copy it synchronously
        // inside the next render event instead of keeping the buffer for every frame.
        const snapshot = await new Promise<HTMLCanvasElement>((resolve, reject) => {
          map.once('render', () => {
            const src = map.getCanvas();
            const copy = document.createElement('canvas');
            copy.width = src.width;
            copy.height = src.height;
            const ctx = copy.getContext('2d');
            if (!ctx) {
              reject(new Error('canvas'));
              return;
            }
            ctx.drawImage(src, 0, 0);
            resolve(copy);
          });
          map.triggerRepaint();
        });
        return compositeWithFooter(snapshot, footerLines, window.devicePixelRatio || 1);
      },
    });

    return () => {
      onHandle(null);
      document.documentElement.dataset.atlasMapReady = '0';
      popup.remove();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once per attempt; handlers read live data through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // Shapes -> source (+ label points for the aggregate circles), fit once.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !shapes) return;
    const src = map.getSource(SRC) as GeoJSONSource | undefined;
    src?.setData(shapes as unknown as Parameters<GeoJSONSource['setData']>[0]);
    const m = new Map<string, { name: string; district: string }>();
    for (const f of shapes.features) m.set(f.properties.id, { name: f.properties.name, district: f.properties.district });
    infoRef.current.names = m;
    if (!fittedRef.current) {
      const b = boundsOf(shapes.features);
      if (b) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        map.fitBounds(b, { padding: 32, animate: !reduced, duration: 600, maxZoom: 11 });
        fittedRef.current = true;
      }
    }
  }, [ready, shapes]);

  // Summary -> feature state (choropleth join) and aggregate circles.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !shapes) return;
    const values = new Map<string, number>();
    const totals = new Map<string, number>();
    for (const r of summary?.rows ?? []) {
      values.set(r.micromarketId, metricOfRow(r, metric));
      totals.set(r.micromarketId, r.projectsTotal);
    }
    infoRef.current.values = values;
    infoRef.current.totals = totals;
    infoRef.current.metricLabel = metricDef(metric).label;
    // Test hook: '1' once MapLibre is idle with the choropleth painted; '0' while loading/refreshing.
    const root = document.documentElement;
    root.dataset.atlasMapReady = '0';
    if (summary !== null) {
      map.once('idle', () => {
        root.dataset.atlasMapReady = '1';
      });
    }
    for (const f of shapes.features) {
      const id = f.properties.id;
      const v = values.get(id);
      map.setFeatureState({ source: SRC, id }, v === undefined ? { cls: undefined, nodata: summary !== null } : { cls: classify(v, classing), nodata: false });
    }
    const maxCount = Math.max(0, ...totals.values());
    const points = shapes.features.flatMap((f) => {
      const p = labelPoint(f.geometry.coordinates);
      const count = totals.get(f.properties.id) ?? 0;
      if (!p || count <= 0) return [];
      return [{ type: 'Feature' as const, properties: { id: f.properties.id, r: circleRadius(count, maxCount) }, geometry: { type: 'Point' as const, coordinates: p } }];
    });
    (map.getSource(SRC_POINTS) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: points });
  }, [ready, shapes, summary, metric, classing]);

  // Selection and compare outlines.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !shapes) return;
    for (const f of shapes.features) {
      const id = f.properties.id;
      map.setFeatureState({ source: SRC, id }, { selected: id === selectedId, compare: compareIds.includes(id) });
    }
  }, [ready, shapes, selectedId, compareIds]);

  return (
    <div className="relative h-full min-h-72 w-full">
      <div ref={hostRef} className="absolute inset-0" role="region" aria-label="Map of MMR micro-markets. Use the list for keyboard selection." />
      {failed ? (
        <div role="alert" className="absolute inset-x-3 top-3 z-10 rounded-md border border-danger bg-background p-3 text-sm">
          <p>The basemap could not be loaded. The micro-market list still works.</p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="mt-2 min-h-11 rounded-md border border-border px-4 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Retry map
          </button>
        </div>
      ) : null}
    </div>
  );
}
