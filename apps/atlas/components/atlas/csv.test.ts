import { describe, expect, it } from 'vitest';
import { csvCell, projectsCsv, summaryCsv, trendsCsv } from './csv';
import { METRICS, metricOfRow } from './metrics';
import { HPI, ID_A, ID_B, META, PROJECTS, SHAPES, SUMMARY, TRENDS } from './__fixtures__/atlas-fixture';

const filters = { from: '2025-01', to: '2026-11', statuses: ['Apartments', 'Under Construction'] };
const ctx = { sources: META.sources, filters };
const names = new Map(SHAPES.features.map((f) => [f.properties.id, f.properties]));

function lines(csv: string): string[] {
  return csv.split('\r\n');
}

describe('csv export', () => {
  it('starts with source, attribution, as-of and filter comment lines', () => {
    for (const csv of [
      summaryCsv(ctx, names, SUMMARY.rows),
      trendsCsv(ctx, new Map([[ID_A, 'Alpha Nagar'], [ID_B, 'Beta Park']]), TRENDS),
      projectsCsv(ctx, 'Alpha Nagar', PROJECTS.rows),
    ]) {
      const l = lines(csv);
      expect(l[0]).toBe('# Source: OpenStreetMap contributors (as of 2026-12-01)');
      expect(l[1]).toContain('# Attribution: © OpenStreetMap contributors (ODbL)');
      expect(l[1]).toContain('Micro-market boundaries: Noesis, derived from OSM, ODbL');
      expect(l[2]).toBe('# As of: 2026-12-01');
      expect(l[3]).toBe('# Filters: from 2025-01 to 2026-11; statuses: Apartments / Under Construction');
      expect(l.filter((x) => x.startsWith('#')).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('reports all statuses when none are chosen', () => {
    const csv = summaryCsv({ sources: META.sources, filters: { from: '2025-01', to: '2025-12' } }, names, []);
    expect(lines(csv)[3]).toBe('# Filters: from 2025-01 to 2025-12; statuses: all');
  });

  it('states a missing as-of rather than hiding it', () => {
    const csv = summaryCsv({ sources: [{ ...META.sources[0]!, asOf: null }], filters }, names, []);
    expect(lines(csv)[2]).toBe('# As of: not yet loaded');
  });

  it('writes one row per micro-market in the summary with a header', () => {
    const l = lines(summaryCsv(ctx, names, SUMMARY.rows)).filter((x) => !x.startsWith('#') && x !== '');
    expect(l[0]).toBe('micro_market,district,mapped_features,tagged_flats,dated_start_built,total_features,features_with_tagged_flats');
    expect(l[1]).toBe('Alpha Nagar,Mumbai Suburban,12,900,5,40,10');
    expect(l).toHaveLength(3);
  });

  it('derives summary values from METRICS in order', () => {
    const r = SUMMARY.rows[0]!;
    const expected = METRICS.map((m) => metricOfRow(r, m.key)).join(',');
    const l = lines(summaryCsv(ctx, names, [r])).filter((x) => !x.startsWith('#') && x !== '');
    expect(l[1]).toBe(`Alpha Nagar,Mumbai Suburban,${expected},${r.unitsKnownProjects}`);
  });

  it('shows Not stated when operator is absent and neutralises formulas', () => {
    const csv = projectsCsv(ctx, 'Alpha Nagar', PROJECTS.rows);
    expect(csv).toContain('MMRDA');
    expect(csv).toContain(',Not stated,');
    expect(csv).toContain("'=Cmd Towers");
    expect(csv).not.toMatch(/(^|,)=Cmd/m);
  });

  it('quotes cells that need it and escapes quotes', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe('');
    expect(csvCell(7)).toBe('7');
    expect(csvCell('@sum')).toBe("'@sum");
  });

  it('falls back to the id when a micro-market name is unknown', () => {
    const csv = trendsCsv(ctx, new Map(), TRENDS);
    expect(csv).toContain(`${ID_A},2026-10,3,200,3,1`);
  });

  it('uses the open-source timestamp wording', () => {
    expect(trendsCsv(ctx, new Map(), TRENDS)).toContain('OpenStreetMap');
    expect(HPI.points.length).toBeGreaterThan(0);
  });
});
