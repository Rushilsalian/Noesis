'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import './map-theme.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AttributionControl, NavigationControl, Popup, Map as MapLibreMap, type GeoJSONSource, type LngLatLike } from 'maplibre-gl';
import { choropleth } from '@noesis/ui/tokens';
import type { MicromarketShapes, MicromarketSummary } from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { atlasTransform, HATCH, SRC, SRC_POINTS, type BasemapPalette, type OverlayPalette } from './basemap';
import { classify, CLASS_TOKENS, type Classing } from './classing';
import { compositeWithFooter } from './export-image';
import { formatCount } from './format';
import { boundsOf, circleRadius, labelPoint } from './geo';
import { BOUNDARY_ATTRIBUTION, metricDef, metricOfRow, type MetricKey } from './metrics';
import { tokenColor } from './theme-colors';

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export interface MapHandle {
  /** Waits for idle, snapshots the canvas without keeping the drawing buffer, adds a footer. */
  exportPng(footerLines: readonly string[]): Promise<Blob>;
}

export interface MapViewProps {
  cityLabel?: string;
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
  ctx.strokeStyle = tokenColor('muted-foreground');
  ctx.globalAlpha = 0.7;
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
  root.className = 'text-small text-popover-foreground';
  lines.forEach(([text, weight], i) => {
    const p = document.createElement('div');
    p.className = weight === 'strong' || i === 0 ? 'font-semibold' : i === 1 ? 'text-muted-foreground' : '';
    p.textContent = text;
    root.appendChild(p);
  });
  return root;
}

/** Token colours for the basemap and the Atlas layers in the current scheme. */
function readPalettes(): { base: BasemapPalette; overlay: OverlayPalette } {
  return {
    base: {
      land: tokenColor('map-land'),
      water: tokenColor('map-water'),
      road: tokenColor('map-road'),
      label: tokenColor('map-label'),
      halo: tokenColor('map-label-halo'),
      contour: tokenColor('map-contour'),
      boundary: tokenColor('map-boundary'),
    },
    overlay: {
      classes: CLASS_TOKENS.map(tokenColor),
      boundary: tokenColor('map-boundary'),
      selected: tokenColor('foreground'),
      compare: tokenColor('highlight'),
      circle: tokenColor('foreground'),
      circleStroke: tokenColor('card'),
      fillOpacity: choropleth.fillOpacity,
    },
  };
}

export function MapView({ cityLabel = 'MMR', shapes, summary, metric, classing, selectedId, compareIds, onSelect, onHandle }: MapViewProps): ReactNode {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  /** Bumped on every style load (first load and scheme switches): feature state is lost with the style. */
  const [styleRev, setStyleRev] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const fittedKeyRef = useRef<string | null>(null);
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
    fittedKeyRef.current = null;
    let teardown: (() => void) | null = null;
    let cancelled = false;

    const create = (): void => {
      if (cancelled) return;
      const narrow = window.matchMedia('(max-width: 767px)').matches;
      const map = new MapLibreMap({
        container: host,
        center: [72.95, 19.1],
        zoom: 8.6,
        attributionControl: false,
        cooperativeGestures: narrow,
      });
      mapRef.current = map;
      let lastScheme = JSON.stringify(readPalettes());
      const applyStyle = (): void => {
        const { base, overlay } = readPalettes();
        map.setStyle(STYLE_URL, { transformStyle: atlasTransform(base, overlay) });
      };
      applyStyle();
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
      let styleOk = false;
      let wired = false;

      map.on('error', () => {
        if (!styleOk) setFailed(true);
      });
      // The hatch pattern is requested by the style and is lost with it: draw it from the current tokens.
      map.on('styleimagemissing', (e) => {
        if (e.id !== HATCH || map.hasImage(HATCH)) return;
        const hatch = hatchImage();
        if (hatch) map.addImage(HATCH, hatch, { pixelRatio: 1 });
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
          lines.push([`${formatCount(info.totals.get(id) ?? 0)} features (aggregate count for this micro-market)`]);
        } else {
          lines.push([v === undefined ? `${info.metricLabel}: no data` : `${info.metricLabel}: ${formatCount(v)}`]);
        }
        popup.setLngLat(lngLat).setDOMContent(popupContent(lines)).addTo(map);
      };
      const wire = (): void => {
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
      };
      map.on('style.load', () => {
        styleOk = true;
        hoverId = null;
        if (!wired) {
          wired = true;
          wire();
        }
        setReady(true);
        setStyleRev((n) => n + 1);
      });

      // Dark mode and the theme toggle change the tokens: restyle, keeping the Atlas data.
      const onScheme = (): void => {
        if (!styleOk) return;
        const next = JSON.stringify(readPalettes());
        if (next === lastScheme) return;
        lastScheme = next;
        applyStyle();
      };
      const observer = new MutationObserver(onScheme);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', onScheme);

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

      teardown = () => {
        observer.disconnect();
        mq.removeEventListener('change', onScheme);
        onHandle(null);
        document.documentElement.dataset.atlasMapReady = '0';
        popup.remove();
        map.remove();
        mapRef.current = null;
      };
    };

    // Paint the shell first: MapLibre starts after the next frame, not inside the hydration task.
    let timer = 0;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(create, 0);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      teardown?.();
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
    const shapesKey = shapes.features.map((f) => f.properties.id).join(',');
    if (fittedKeyRef.current !== shapesKey) {
      const b = boundsOf(shapes.features);
      if (b) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        map.fitBounds(b, { padding: 32, animate: !reduced, duration: 600, maxZoom: 11 });
        fittedKeyRef.current = shapesKey;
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
  }, [ready, styleRev, shapes, summary, metric, classing]);

  // Selection and compare outlines.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !shapes) return;
    for (const f of shapes.features) {
      const id = f.properties.id;
      map.setFeatureState({ source: SRC, id }, { selected: id === selectedId, compare: compareIds.includes(id) });
    }
  }, [ready, styleRev, shapes, selectedId, compareIds]);

  return (
    <div className="atlas-map atlas-map-backdrop relative h-full min-h-72 w-full">
      {/* MapLibre sets position:relative on its container, so the container fills an absolutely placed wrapper. */}
      <div className="absolute inset-0">
        <div ref={hostRef} className="h-full w-full" role="region" aria-label={`Map of ${cityLabel} micro-markets. Use the list for keyboard selection.`} />
      </div>
      {failed ? (
        <div role="alert" className="absolute inset-x-3 top-3 z-10 flex flex-col items-start gap-2 rounded-md border border-danger/40 bg-card p-3 text-small shadow-md">
          <p>The basemap could not be loaded. The micro-market list still works.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Retry map
          </Button>
        </div>
      ) : null}
    </div>
  );
}
