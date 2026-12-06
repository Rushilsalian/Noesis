import 'server-only';
import type { AtlasCity } from '@noesis/shared';
import { z } from 'zod';

/**
 * OpenStreetMap (ODbL 1.0) urban development, housing, commercial, and transit feature normaliser.
 * Zero RERA dependency. Only allow-listed structural fields are kept; mapper names or personal
 * identifiers are never read or stored.
 */

export const MMR_BBOX = { minLat: 18.8, maxLat: 19.55, minLon: 72.72, maxLon: 73.3 } as const;
export const BLR_BBOX = { minLat: 12.74, maxLat: 13.28, minLon: 77.45, maxLon: 77.84 } as const;
export const CITY_BBOX: Readonly<Record<AtlasCity, { readonly minLat: number; readonly maxLat: number; readonly minLon: number; readonly maxLon: number }>> = {
  MMR: MMR_BBOX,
  BLR: BLR_BBOX,
};

export const GEOFABRIK_PBF_URL = 'https://download.geofabrik.de/asia/india/western-zone-latest.osm.pbf';
export const GEOFABRIK_SOUTH_PBF_URL = 'https://download.geofabrik.de/asia/india/southern-zone-latest.osm.pbf';

export type OsmCategory = 'Apartments' | 'Residential' | 'Under Construction' | 'Commercial' | 'Transit Hub';

export const OSM_CATEGORIES: readonly OsmCategory[] = [
  'Apartments',
  'Residential',
  'Under Construction',
  'Commercial',
  'Transit Hub',
] as const;

const RawOsmElement = z.object({
  type: z.enum(['node', 'way']),
  id: z.number().int().positive(),
  lat: z.number().finite().optional(),
  lon: z.number().finite().optional(),
  center: z.object({ lat: z.number().finite(), lon: z.number().finite() }).optional(),
  timestamp: z.string().optional(),
  tags: z.record(z.string(), z.string()).optional(),
});

export type RawOsmElementInput = z.input<typeof RawOsmElement>;

export interface NormalisedOsmFeature {
  externalRef: string;
  name: string;
  category: OsmCategory;
  statusRaw: string;
  operator: string | null;
  totalUnits: number | null;
  mappedDate: string | null;
  startDate: string | null;
  district: string | null;
  locality: string | null;
  pincode: string | null;
  lat: number;
  lon: number;
}

export type OsmNormaliseResult = NormalisedOsmFeature | { rejected: true; reason: string };

export function isOsmRejected(r: OsmNormaliseResult): r is { rejected: true; reason: string } {
  return 'rejected' in r;
}

/** Classifies OSM tags into one of the five Atlas open-source urban feature categories. */
export function classifyOsmTags(tags: Record<string, string>): { category: OsmCategory; statusRaw: string } | null {
  const b = tags.building?.trim().toLowerCase();
  const lu = tags.landuse?.trim().toLowerCase();
  const rw = tags.railway?.trim().toLowerCase();
  const st = tags.station?.trim().toLowerCase();

  if (b === 'construction') return { category: 'Under Construction', statusRaw: 'building=construction' };
  if (lu === 'construction') return { category: 'Under Construction', statusRaw: 'landuse=construction' };
  if (b === 'apartments') return { category: 'Apartments', statusRaw: 'building=apartments' };
  if (b === 'residential') return { category: 'Residential', statusRaw: 'building=residential' };
  if (lu === 'residential') return { category: 'Residential', statusRaw: 'landuse=residential' };
  if (b === 'commercial' || b === 'office' || b === 'retail') {
    return { category: 'Commercial', statusRaw: `building=${b}` };
  }
  if (lu === 'commercial') return { category: 'Commercial', statusRaw: 'landuse=commercial' };
  if (rw === 'station' || st === 'subway') {
    return { category: 'Transit Hub', statusRaw: st === 'subway' ? 'station=subway' : 'railway=station' };
  }
  return null;
}

function cleanText(raw: string | undefined, max: number): string | null {
  if (!raw) return null;
  const s = raw.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim();
  if (s.length === 0) return null;
  return s.length > max ? s.slice(0, max) : s;
}

function parseIsoDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const head = raw.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(head)) return null;
  const y = Number(head.slice(0, 4));
  const m = Number(head.slice(5, 7));
  const d = Number(head.slice(8, 10));
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) return null;
  return head;
}

function parseFlats(raw: string | undefined): number | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!/^\d{1,6}$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

function parsePincode(raw: string | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  return /^[0-9]{6}$/.test(s) ? s : null;
}

export function normaliseOsmElement(raw: unknown, city: AtlasCity = 'MMR'): OsmNormaliseResult {
  const parsed = RawOsmElement.safeParse(raw);
  if (!parsed.success) return { rejected: true, reason: 'bad_shape' };
  const el = parsed.data;
  const tags = el.tags ?? {};
  const cls = classifyOsmTags(tags);
  if (!cls) return { rejected: true, reason: 'unclassified' };

  const bbox = CITY_BBOX[city];
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat === undefined || lon === undefined) return { rejected: true, reason: 'no_coordinates' };
  if (lat < bbox.minLat || lat > bbox.maxLat || lon < bbox.minLon || lon > bbox.maxLon) {
    return { rejected: true, reason: 'outside_bbox' };
  }

  const externalRef = `osm:${el.type === 'node' ? 'n' : 'w'}:${el.id}`;
  const rawName = cleanText(tags.name ?? tags['name:en'] ?? tags['addr:housename'], 200);
  // Keep named features across all categories, plus unnamed active construction footprints.
  const name = rawName ?? (cls.category === 'Under Construction' ? `Construction site (${externalRef})` : null);
  if (!name) return { rejected: true, reason: 'unnamed' };

  const operator = cls.category === 'Transit Hub' ? cleanText(tags.operator, 200) : null;
  const mappedDate = parseIsoDate(el.timestamp);
  const startDate = parseIsoDate(tags.start_date);

  return {
    externalRef,
    name,
    category: cls.category,
    statusRaw: cls.statusRaw,
    operator,
    totalUnits: parseFlats(tags['building:flats']),
    mappedDate,
    startDate,
    district: cleanText(tags['addr:district'], 100),
    locality: cleanText(tags['addr:suburb'] ?? tags['addr:city'], 120),
    pincode: parsePincode(tags['addr:postcode']),
    lat,
    lon,
  };
}

/** Shapes a normalised OSM feature for `noesis_atlas_upsert_projects`. */
export function toOsmRpcRow(f: NormalisedOsmFeature): Record<string, unknown> {
  return {
    external_ref: f.externalRef,
    name: f.name,
    promoter_type: f.operator ? 'authority' : 'other',
    developer: f.operator,
    district: f.district,
    taluka: null,
    village: null,
    locality: f.locality,
    pincode: f.pincode,
    status: f.category,
    total_units: f.totalUnits !== null ? String(f.totalUnits) : null,
    registration_date: f.mappedDate,
    completion_date_original: f.startDate,
    possession_date: f.startDate,
    lat: f.lat.toFixed(6),
    lon: f.lon.toFixed(6),
    raw: {
      external_ref_original: f.externalRef,
      status_raw: f.statusRaw,
    },
  };
}

/** Builds a lightweight Overpass QL query for incremental city edits since `sinceIso` (UTC). */
export function buildOverpassIncrementalQuery(sinceIso: string, city: AtlasCity = 'MMR'): string {
  const bbox = CITY_BBOX[city];
  const b = `${bbox.minLat},${bbox.minLon},${bbox.maxLat},${bbox.maxLon}`;
  return [
    '[out:json][timeout:25];',
    '(',
    `  nwr["building"~"^(apartments|residential|construction|commercial|office|retail)$"](newer:"${sinceIso}")(${b});`,
    `  nwr["landuse"~"^(construction|residential|commercial)$"](newer:"${sinceIso}")(${b});`,
    `  nwr["railway"="station"](newer:"${sinceIso}")(${b});`,
    `  nwr["station"="subway"](newer:"${sinceIso}")(${b});`,
    ');',
    'out center meta 500;',
  ].join('');
}

