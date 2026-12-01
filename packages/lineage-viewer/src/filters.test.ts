import { describe, expect, it } from 'vitest';
import { goldenGraph } from '../../shared/src/__fixtures__/lineage-golden';
import { activeFilterCount, applyFilters, createDefaultFilters, toggleInSet } from './filters';
import { buildIndex, EXTERNAL_CLUSTER } from './model';

const index = buildIndex(goldenGraph);
const base = createDefaultFilters(index);

describe('filters', () => {
  it('shows everything by default', () => {
    const out = applyFilters(index, base);
    expect(out.nodeIds.size).toBe(goldenGraph.nodes.length);
    expect(out.edges.length).toBe(goldenGraph.edges.length);
    expect(activeFilterCount(index, base)).toBe(0);
  });

  it('filters by node type and drops dangling edges', () => {
    const f = { ...base, nodeTypes: toggleInSet(base.nodeTypes, 'procedure') };
    const out = applyFilters(index, f);
    expect(out.nodeIds.has('[dbo].[usp_archive]')).toBe(false);
    expect(out.edges.every((e) => out.nodeIds.has(e.from) && out.nodeIds.has(e.to))).toBe(true);
    expect(activeFilterCount(index, f)).toBe(1);
  });

  it('filters by edge kind', () => {
    const f = { ...base, edgeKinds: new Set(['writes' as const]) };
    const out = applyFilters(index, f);
    expect(out.edges.every((e) => e.kind === 'writes')).toBe(true);
    expect(out.nodeIds.size).toBe(goldenGraph.nodes.length);
  });

  it('parse status only affects modules', () => {
    const f = { ...base, parseStatuses: new Set(['failed' as const]) };
    const out = applyFilters(index, f);
    expect(out.nodeIds.has('[dbo].[usp_archive]')).toBe(false);
    expect(out.nodeIds.has('[dbo].[orders]')).toBe(true);
  });

  it('filters by schema, including the external cluster', () => {
    const f = { ...base, schemas: toggleInSet(base.schemas, EXTERNAL_CLUSTER) };
    const out = applyFilters(index, f);
    expect(out.nodeIds.has('[other].[db].[dbo].[remote]')).toBe(false);
    expect(out.nodeIds.has('[dbo].[orders]')).toBe(true);
  });

  it('builds directional adjacency', () => {
    const out = applyFilters(index, base);
    expect(out.down.get('[dbo].[orders]')).toContain('[dbo].[usp_archive]');
    expect(out.up.get('[dbo].[usp_archive]')).toContain('[dbo].[orders]');
  });
});
