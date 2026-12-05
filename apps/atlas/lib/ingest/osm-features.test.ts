import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  buildOverpassIncrementalQuery,
  classifyOsmTags,
  isOsmRejected,
  normaliseOsmElement,
  toOsmRpcRow,
} from './osm-features';

describe('classifyOsmTags', () => {
  it('maps OSM building/landuse/railway tags into the 5 categories', () => {
    expect(classifyOsmTags({ building: 'apartments' })).toEqual({ category: 'Apartments', statusRaw: 'building=apartments' });
    expect(classifyOsmTags({ building: 'construction' })).toEqual({ category: 'Under Construction', statusRaw: 'building=construction' });
    expect(classifyOsmTags({ landuse: 'construction' })).toEqual({ category: 'Under Construction', statusRaw: 'landuse=construction' });
    expect(classifyOsmTags({ landuse: 'residential' })).toEqual({ category: 'Residential', statusRaw: 'landuse=residential' });
    expect(classifyOsmTags({ building: 'office' })).toEqual({ category: 'Commercial', statusRaw: 'building=office' });
    expect(classifyOsmTags({ railway: 'station', station: 'subway' })).toEqual({ category: 'Transit Hub', statusRaw: 'station=subway' });
    expect(classifyOsmTags({ highway: 'primary' })).toBeNull();
  });
});

describe('normaliseOsmElement', () => {
  it('accepts named MMR apartments with flats, postcode and timestamp', () => {
    const res = normaliseOsmElement({
      type: 'way',
      id: 102537882,
      center: { lat: 19.17336, lon: 72.84571 },
      timestamp: '2026-05-21T10:12:00Z',
      tags: {
        building: 'apartments',
        name: 'Grand Sarowar Premiere',
        'building:flats': '144',
        'addr:suburb': 'Goregaon East',
        'addr:postcode': '400063',
        start_date: '2022-03-15',
      },
    });
    expect(isOsmRejected(res)).toBe(false);
    if (isOsmRejected(res)) return;
    expect(res).toMatchObject({
      externalRef: 'osm:w:102537882',
      name: 'Grand Sarowar Premiere',
      category: 'Apartments',
      totalUnits: 144,
      mappedDate: '2026-05-21',
      startDate: '2022-03-15',
      locality: 'Goregaon East',
      pincode: '400063',
      operator: null,
    });
    const rpc = toOsmRpcRow(res);
    expect(rpc).toMatchObject({
      external_ref: 'osm:w:102537882',
      promoter_type: 'other',
      developer: null,
      status: 'Apartments',
      total_units: '144',
      registration_date: '2026-05-21',
      possession_date: '2022-03-15',
    });
  });

  it('keeps unnamed construction footprints with deterministic synthetic name', () => {
    const res = normaliseOsmElement({
      type: 'way',
      id: 999111,
      center: { lat: 19.05, lon: 72.85 },
      timestamp: '2025-07-01T00:00:00Z',
      tags: { landuse: 'construction' },
    });
    expect(isOsmRejected(res)).toBe(false);
    if (isOsmRejected(res)) return;
    expect(res.name).toBe('Construction site (osm:w:999111)');
    expect(res.category).toBe('Under Construction');
  });

  it('rejects unnamed non-construction buildings and out-of-bbox features', () => {
    expect(
      normaliseOsmElement({
        type: 'way',
        id: 1,
        center: { lat: 19.05, lon: 72.85 },
        tags: { building: 'apartments' },
      }),
    ).toEqual({ rejected: true, reason: 'unnamed' });

    expect(
      normaliseOsmElement({
        type: 'node',
        id: 2,
        lat: 28.6,
        lon: 77.2,
        tags: { building: 'apartments', name: 'Delhi Apt' },
      }),
    ).toEqual({ rejected: true, reason: 'outside_bbox' });
  });

  it('records transit operator only under authority promoter_type', () => {
    const res = normaliseOsmElement({
      type: 'node',
      id: 30518283,
      lat: 19.38267,
      lon: 72.83202,
      timestamp: '2024-11-30T00:00:00Z',
      tags: { railway: 'station', name: 'Vasai Road', operator: 'WR' },
    });
    expect(isOsmRejected(res)).toBe(false);
    if (isOsmRejected(res)) return;
    expect(toOsmRpcRow(res)).toMatchObject({
      promoter_type: 'authority',
      developer: 'WR',
      status: 'Transit Hub',
    });
  });
});

describe('buildOverpassIncrementalQuery', () => {
  it('scopes query to MMR bbox and newer timestamp', () => {
    const q = buildOverpassIncrementalQuery('2026-12-03T00:00:00Z');
    expect(q).toContain('newer:"2026-12-03T00:00:00Z"');
    expect(q).toContain('18.8,72.72,19.55,73.3');
  });

  it('supports Bengaluru BLR bbox normalization and Overpass query', () => {
    const res = normaliseOsmElement(
      {
        type: 'way',
        id: 778899,
        center: { lat: 12.9716, lon: 77.6412 },
        tags: { building: 'apartments', name: 'Indiranagar Heights', 'addr:suburb': 'Indiranagar' },
      },
      'BLR',
    );
    expect(isOsmRejected(res)).toBe(false);
    if (!isOsmRejected(res)) {
      expect(res.name).toBe('Indiranagar Heights');
      expect(res.locality).toBe('Indiranagar');
    }
    const blrQuery = buildOverpassIncrementalQuery('2026-12-05T00:00:00Z', 'BLR');
    expect(blrQuery).toContain('12.74,77.45,13.28,77.84');
  });
});

