import type { HpiSeries, MicromarketShapes, MicromarketSummary, ProjectsPage, TrendsResponse } from '@noesis/shared';

/** Test-only data. Never imported from runtime code. */
export const ID_A = '11111111-1111-4111-8111-111111111111';
export const ID_B = '22222222-2222-4222-8222-222222222222';
export const ID_C = '33333333-3333-4333-8333-333333333333';

export const META = {
  sources: [
    {
      slug: 'osm',
      name: 'OpenStreetMap contributors',
      attribution: '© OpenStreetMap contributors (ODbL). Micro-market boundaries and urban features: Noesis, derived from OSM, ODbL.',
      asOf: '2026-12-01',
    },
  ],
};

function square(x: number, y: number, s: number): number[][][][] {
  return [[[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]]];
}

export const SHAPES: MicromarketShapes = {
  type: 'FeatureCollection',
  boundaryVersion: 1,
  meta: META,
  features: [
    { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: square(72.8, 19.0, 0.1) }, properties: { id: ID_A, slug: 'alpha', name: 'Alpha Nagar', district: 'Mumbai Suburban' } },
    { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: square(72.95, 19.1, 0.1) }, properties: { id: ID_B, slug: 'beta', name: 'Beta Park', district: 'Thane' } },
    { type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: square(73.05, 19.2, 0.1) }, properties: { id: ID_C, slug: 'gamma', name: 'Gamma =Hill', district: 'Raigad' } },
  ],
};

export const SUMMARY: MicromarketSummary = {
  meta: META,
  unmatched: { count: 12, ambiguous: 3 },
  rows: [
    { micromarketId: ID_A, projectsTotal: 40, projectsRegistered: 12, unitsLaunched: 900, unitsKnownProjects: 10, completionsDue: 5 },
    { micromarketId: ID_B, projectsTotal: 25, projectsRegistered: 0, unitsLaunched: 0, unitsKnownProjects: 0, completionsDue: 2 },
  ],
};

export const TRENDS: TrendsResponse = {
  meta: META,
  series: [
    {
      micromarketId: ID_A,
      points: [
        { month: '2026-10', projectsRegistered: 3, unitsLaunched: 200, unitsKnownProjects: 3, completionsDue: 1 },
        { month: '2026-11', projectsRegistered: 4, unitsLaunched: 300, unitsKnownProjects: 3, completionsDue: 2 },
      ],
    },
    {
      micromarketId: ID_B,
      points: [
        { month: '2026-10', projectsRegistered: 0, unitsLaunched: 0, unitsKnownProjects: 0, completionsDue: 0 },
        { month: '2026-11', projectsRegistered: 1, unitsLaunched: 80, unitsKnownProjects: 1, completionsDue: 0 },
      ],
    },
  ],
};

export const PROJECTS: ProjectsPage = {
  meta: META,
  cursor: null,
  rows: [
    { externalRef: 'osm:w:102537882', name: 'Sample Heights', promoterType: 'authority', promoterName: 'MMRDA', status: 'Apartments', registrationDate: '2026-10-05', possessionDate: '2029-12-31', completionDateOriginal: '2029-06-30' },
    { externalRef: 'osm:w:999111', name: '=Cmd Towers', promoterType: 'other', promoterName: null, status: null, registrationDate: null, possessionDate: null, completionDateOriginal: null },
  ],
};

export const HPI: HpiSeries = {
  city: 'Mumbai',
  basePeriod: 'Base 2010-11 = 100',
  label: 'RBI housing index, Mumbai',
  meta: { sources: [{ slug: 'data_gov_in', name: 'Open Government Data (data.gov.in)', attribution: 'Source: Open Government Data (OGD) Platform India (data.gov.in)', asOf: '2026-11-15' }] },
  points: [
    { quarter: '2026-03-31', value: 120.5 },
    { quarter: '2026-06-30', value: 123.1 },
  ],
};
