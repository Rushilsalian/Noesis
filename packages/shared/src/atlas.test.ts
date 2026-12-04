import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ATLAS_ERRORS,
  ApiErrorCode,
  AtlasFilters,
  AtlasMeta,
  AtlasQuery,
  HpiSeries,
  IsoMonth,
  MicromarketShapes,
  MicromarketSummary,
  ProjectsPage,
  TrendsRequest,
  TrendsResponse,
  defaultAtlasRange,
  monthSpan,
} from './index';

const id = '3f8a1c2e-5b7d-4e9a-8c1d-2a4b6c8d0e1f';
const ws = '5f8a1c2e-5b7d-4e9a-8c1d-2a4b6c8d0e1f';
const meta = {
  sources: [{ slug: 'maharera', name: 'MahaRERA', attribution: 'Source: MahaRERA', asOf: '2026-12-03' }],
};

describe('IsoMonth and filters', () => {
  it.each(['2024-01', '2026-12'])('accepts %s', (m) => expect(IsoMonth.safeParse(m).success).toBe(true));
  it.each(['2024-13', '2024-00', '2024-1', '2024-01-01', ''])('rejects %j', (m) =>
    expect(IsoMonth.safeParse(m).success).toBe(false),
  );

  it('accepts from == to and a 120 month span', () => {
    expect(AtlasFilters.safeParse({ from: '2024-05', to: '2024-05' }).success).toBe(true);
    expect(monthSpan('2015-01', '2024-12')).toBe(120);
    expect(AtlasFilters.safeParse({ from: '2015-01', to: '2024-12' }).success).toBe(true);
  });
  it('rejects to before from and spans over 120 months', () => {
    expect(AtlasFilters.safeParse({ from: '2024-05', to: '2024-04' }).success).toBe(false);
    expect(AtlasFilters.safeParse({ from: '2015-01', to: '2025-01' }).success).toBe(false);
  });
  it('rejects unknown keys', () => {
    expect(AtlasFilters.safeParse({ from: '2024-01', to: '2024-02', price: 1 }).success).toBe(false);
  });
  it('defaults to the last 24 months', () => {
    const r = defaultAtlasRange(new Date('2026-12-15T00:00:00Z'));
    expect(r).toEqual({ from: '2025-01', to: '2026-12' });
    expect(monthSpan(r.from, r.to)).toBe(24);
    expect(AtlasFilters.safeParse(r).success).toBe(true);
  });
});

describe('AtlasQuery', () => {
  it('requires a uuid workspaceId and rejects extras', () => {
    expect(AtlasQuery.safeParse({ workspaceId: ws }).success).toBe(true);
    expect(AtlasQuery.safeParse({ workspaceId: 'x' }).success).toBe(false);
    expect(AtlasQuery.safeParse({ workspaceId: ws, plan: 'atlas' }).success).toBe(false);
  });
});

describe('TrendsRequest', () => {
  const filters = { from: '2025-01', to: '2025-12' };
  it('accepts 1 to 4 ids', () => {
    for (const n of [1, 2, 3, 4]) {
      const ids = Array.from({ length: n }, (_, i) => `${i}f8a1c2e-5b7d-4e9a-8c1d-2a4b6c8d0e1f`);
      expect(TrendsRequest.safeParse({ workspaceId: ws, micromarketIds: ids, filters }).success).toBe(true);
    }
  });
  it('rejects 0 and more than 4 ids', () => {
    const five = Array.from({ length: 5 }, (_, i) => `${i}f8a1c2e-5b7d-4e9a-8c1d-2a4b6c8d0e1f`);
    expect(TrendsRequest.safeParse({ workspaceId: ws, micromarketIds: [], filters }).success).toBe(false);
    expect(TrendsRequest.safeParse({ workspaceId: ws, micromarketIds: five, filters }).success).toBe(false);
  });
  it('rejects non-uuid ids', () => {
    expect(TrendsRequest.safeParse({ workspaceId: ws, micromarketIds: ['abc'], filters }).success).toBe(false);
  });
});

describe('responses', () => {
  const feature = {
    type: 'Feature',
    geometry: { type: 'MultiPolygon', coordinates: [[[[72.8, 19.0], [72.9, 19.0], [72.9, 19.1], [72.8, 19.0]]]] },
    properties: { id, slug: 'bandra-west', name: 'Bandra West', district: 'Mumbai Suburban' },
  };

  it('parses shapes', () => {
    const v = { type: 'FeatureCollection', features: [feature], boundaryVersion: 1, meta };
    expect(MicromarketShapes.safeParse(v).success).toBe(true);
    expect(MicromarketShapes.safeParse({ ...v, boundaryVersion: undefined }).success).toBe(false);
    expect(MicromarketShapes.safeParse({ ...v, meta: undefined }).success).toBe(false);
  });

  it('parses summary and trends', () => {
    const row = {
      micromarketId: id,
      projectsTotal: 10,
      projectsRegistered: 4,
      unitsLaunched: 200,
      unitsKnownProjects: 3,
      completionsDue: 2,
    };
    expect(MicromarketSummary.safeParse({ rows: [row], unmatched: { count: 5, ambiguous: 1 }, meta }).success).toBe(true);
    const point = { month: '2025-01', projectsRegistered: 1, unitsLaunched: 0, unitsKnownProjects: 0, completionsDue: 0 };
    expect(TrendsResponse.safeParse({ series: [{ micromarketId: id, points: [point] }], meta }).success).toBe(true);
  });

  it('parses a projects page with nullable promoter name and a cursor', () => {
    const project = {
      externalRef: 'P51800000001',
      name: 'Example Heights',
      promoterType: 'Individual',
      promoterName: null,
      status: 'Ongoing',
      registrationDate: '2025-02-03',
      possessionDate: '2027-12-31',
      completionDateOriginal: '2026-12-31',
    };
    expect(ProjectsPage.safeParse({ rows: [project], cursor: 'abc', meta }).success).toBe(true);
    expect(ProjectsPage.safeParse({ rows: [project], cursor: null, meta }).success).toBe(true);
  });

  it('parses HPI', () => {
    const v = { city: 'Mumbai', points: [{ quarter: '2025-01-01', value: 123.4 }], basePeriod: '2010-11=100', label: 'RBI HPI', meta };
    expect(HpiSeries.safeParse(v).success).toBe(true);
  });

  it('requires meta.sources entries to carry slug, name, attribution, asOf', () => {
    expect(AtlasMeta.safeParse({ sources: [{ slug: 'x', name: 'n' }] }).success).toBe(false);
  });
});

describe('no price fields', () => {
  const priceKeys = ['price', 'ratePsf', 'rate_psf', 'medianRatePsf', 'totalValueInr', 'txnValue', 'amount'];

  it('rejects price-like keys on every object level that takes input', () => {
    const point = { month: '2025-01', projectsRegistered: 1, unitsLaunched: 0, unitsKnownProjects: 0, completionsDue: 0 };
    const project = {
      externalRef: 'P1',
      name: 'N',
      promoterType: null,
      promoterName: null,
      status: null,
      registrationDate: null,
      possessionDate: null,
      completionDateOriginal: null,
    };
    for (const k of priceKeys) {
      expect(TrendsResponse.safeParse({ series: [{ micromarketId: id, points: [{ ...point, [k]: 1 }] }], meta }).success).toBe(false);
      expect(ProjectsPage.safeParse({ rows: [{ ...project, [k]: 1 }], cursor: null, meta }).success).toBe(false);
      expect(MicromarketSummary.safeParse({ rows: [], unmatched: { count: 0, ambiguous: 0 }, meta, [k]: 1 }).success).toBe(false);
      expect(AtlasFilters.safeParse({ from: '2025-01', to: '2025-02', [k]: 1 }).success).toBe(false);
    }
  });

  it('declares no price-like property names in any schema', () => {
    const schemas = { MicromarketShapes, MicromarketSummary, TrendsRequest, TrendsResponse, ProjectsPage, HpiSeries };
    const bad = /price|rate|psf|inr|amount|txn|transaction/i;
    const keys = (n: unknown, out: string[] = []): string[] => {
      if (Array.isArray(n)) n.forEach((x) => keys(x, out));
      else if (n && typeof n === 'object') {
        for (const [k, v] of Object.entries(n)) {
          if (k === 'properties' && v && typeof v === 'object') out.push(...Object.keys(v));
          keys(v, out);
        }
      }
      return out;
    };
    for (const [name, s] of Object.entries(schemas)) {
      const found = keys(z.toJSONSchema(s, { io: 'input' })).filter((k) => bad.test(k));
      expect(found, name).toEqual([]);
    }
  });
});

describe('errors', () => {
  it('has atlas_plan_required as 403', () => {
    expect(ApiErrorCode.options).toContain('atlas_plan_required');
    expect(ATLAS_ERRORS.atlas_plan_required.status).toBe(403);
  });
});
