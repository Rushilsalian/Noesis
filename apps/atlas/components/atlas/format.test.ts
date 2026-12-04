import { describe, expect, it } from 'vitest';
import { asOfText, footerLines, formatCount, mergeSources, promoterDisplay, sourceText, unmatchedNote } from './format';
import { hpiLine } from './detail-panel';
import { toTrendMetric } from './compare-panel';
import { HPI, META, PROJECTS } from './__fixtures__/atlas-fixture';

describe('operator display', () => {
  it('shows Not stated when the operator name is null or blank', () => {
    expect(promoterDisplay({ promoterName: null })).toBe('Not stated');
    expect(promoterDisplay({ promoterName: '  ' })).toBe('Not stated');
    expect(promoterDisplay({ promoterName: null, promoterType: 'other' })).toBe('Not stated');
  });
  it('shows a tagged authority operator name as is', () => {
    expect(promoterDisplay(PROJECTS.rows[0]!)).toBe('MMRDA');
  });
});

describe('unmatched note', () => {
  it('adds unmatched and ambiguous', () => {
    expect(unmatchedNote({ count: 12, ambiguous: 3 })).toBe('15 features not assigned to a micro-market (3 matched more than one)');
  });
  it('omits the parenthetical when nothing is ambiguous', () => {
    expect(unmatchedNote({ count: 4, ambiguous: 0 })).toBe('4 features not assigned to a micro-market');
  });
  it('shows when only ambiguous features exist', () => {
    expect(unmatchedNote({ count: 0, ambiguous: 2 })).toBe('2 features not assigned to a micro-market (2 matched more than one)');
  });
  it('is hidden when both are zero', () => {
    expect(unmatchedNote({ count: 0, ambiguous: 0 })).toBeNull();
  });
});

describe('source and as-of text', () => {
  it('formats the source line with as-of', () => {
    expect(sourceText(META.sources)).toBe('Source: OpenStreetMap contributors (as of 2026-12-01)');
    expect(asOfText(META.sources)).toBe('2026-12-01');
  });
  it('merges by slug and keeps the oldest as-of', () => {
    const merged = mergeSources(META, { sources: [{ ...META.sources[0]!, asOf: '2026-11-01' }] }, null, undefined);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.asOf).toBe('2026-11-01');
  });
  it('builds export footers with attribution, source, as-of and filters', () => {
    const f = footerLines('Title', META.sources, { from: '2025-01', to: '2025-12' }, ['Boundaries note']);
    expect(f[0]).toBe('Title');
    expect(f[1]).toContain('As of 2026-12-01');
    expect(f[2]).toContain('Attribution: © OpenStreetMap contributors (ODbL)');
    expect(f[3]).toContain('2025-01 to 2025-12');
  });
});

describe('numbers and context line', () => {
  it('groups counts the Indian way', () => {
    expect(formatCount(1234567)).toBe('12,34,567');
  });
  it('prints the latest raw index and base with no derived change', () => {
    const line = hpiLine(HPI) ?? '';
    expect(line).toContain('123.1');
    expect(line).toContain('Base 2010-11 = 100');
    expect(line).not.toContain('%');
    expect(line).not.toContain('120.5');
  });
  it('returns null for an empty series', () => {
    expect(hpiLine({ ...HPI, points: [] })).toBeNull();
  });
  it('maps the active projects metric to a monthly series that exists', () => {
    expect(toTrendMetric('activeProjects')).toBe('projectsRegistered');
    expect(toTrendMetric('unitsLaunched')).toBe('unitsLaunched');
  });
});
