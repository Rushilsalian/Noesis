import { describe, expect, it } from 'vitest';
import { compileQuery, resolveDashboardFilters } from '@noesis/query-engine';
import { dataset, spec } from '../../../../../packages/query-engine/src/compiler/fixtures';
import { filterValueIssue, mergeFilterValues } from './filters';

const f = {
  id: 'regions',
  label: 'Regions',
  control: 'multi_select' as const,
  targets: [{ datasetId: dataset.id, field: dataset.dimensions[0]!.name }],
};
const sets = new Map([[dataset.id, dataset]]);

describe('fixed multi_select', () => {
  it('mint rejects an empty list and accepts a non-empty one', () => {
    expect(filterValueIssue(f, [], sets)).not.toBeNull();
    expect(filterValueIssue(f, ['West'], sets)).toBeNull();
  });
  it('an empty FIXED list restricts to nothing (false predicate), an empty client list does not restrict', () => {
    const base = spec({ measures: [dataset.measures[0]!.name] });
    const m = mergeFilterValues({}, [], { regions: [] });
    const values = m.ok ? m.values : undefined;
    const fixed = resolveDashboardFilters(base, [f], values, new Set(['regions']));
    expect(fixed.filters).toHaveLength(base.filters.length + 1);
    const c = compileQuery({ spec: fixed, dataset, dialect: 'postgres', scope: { kind: 'tenant', value: 'acme' } });
    expect(c.sql).toContain('1 = 0');
    const client = resolveDashboardFilters(base, [f], { regions: [] });
    expect(client.filters).toHaveLength(base.filters.length);
  });
});
