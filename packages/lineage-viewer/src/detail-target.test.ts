import { describe, expect, it } from 'vitest';
import { applyFilters, createDefaultFilters } from './filters';
import { buildIndex } from './model';
import { DETAIL_MAX_NODES, OVERVIEW_THRESHOLD } from './overview/model';
import { makeGraph } from './test-utils';
import { EMPTY_FILTERED, expandAllToggles, restrictFiltered, selectDetail, viewKindFor, type DetailTarget } from './detail-target';

const index = buildIndex(makeGraph({ tables: 120, procs: 120, schemas: 3 }));
const filtered = applyFilters(index, createDefaultFilters(index));
const cluster = (schemas: string[]): DetailTarget => ({ kind: 'cluster', key: schemas[0] ?? '', label: schemas.join(','), schemas });

describe('viewKindFor', () => {
  it('uses the classic view up to 2,000 objects and the overview above', () => {
    expect(OVERVIEW_THRESHOLD).toBe(2000);
    expect(viewKindFor(0, null)).toBe('standard');
    expect(viewKindFor(2000, null)).toBe('standard');
    expect(viewKindFor(2001, null)).toBe('overview');
    expect(viewKindFor(20_000, null)).toBe('overview');
  });

  it('goes to detail only above the threshold and when a target is chosen', () => {
    const target = cluster(['s0']);
    expect(viewKindFor(20_000, target)).toBe('detail');
    expect(viewKindFor(1999, target)).toBe('standard');
  });
});

describe('selectDetail', () => {
  it('returns every node of a cluster that fits', () => {
    const selection = selectDetail(index, filtered, cluster(['s1']));
    expect(selection.truncated).toBe(false);
    expect(selection.ids.size).toBe(80);
    for (const id of selection.ids) expect(index.nodeById.get(id)?.schema).toBe('s1');
  });

  it('unions the schemas of a merged cluster', () => {
    expect(selectDetail(index, filtered, cluster(['s0', 's2'])).ids.size).toBe(160);
  });

  it('keeps the best connected nodes when a cluster is over the cap', () => {
    const selection = selectDetail(index, filtered, cluster(['s0', 's1', 's2']), 50);
    expect(selection.truncated).toBe(true);
    expect(selection.ids.size).toBe(50);
    const degree = (id: string): number => (filtered.down.get(id)?.length ?? 0) + (filtered.up.get(id)?.length ?? 0);
    const kept = Math.min(...[...selection.ids].map(degree));
    const dropped = Math.max(...[...filtered.nodeIds].filter((id) => !selection.ids.has(id)).map(degree));
    expect(kept).toBeGreaterThanOrEqual(dropped);
  });

  it('caps a neighbourhood at 1,500 nodes by default, nearest first', () => {
    expect(DETAIL_MAX_NODES).toBe(1500);
    const proc = index.graph.nodes.find((n) => n.type === 'procedure');
    if (!proc) throw new Error('no procedure');
    const one = selectDetail(index, filtered, { kind: 'neighbourhood', nodeId: proc.id, hops: 1, direction: 'both' });
    expect(one.ids.has(proc.id)).toBe(true);
    expect(one.ids.size).toBeGreaterThan(1);
    const capped = selectDetail(index, filtered, { kind: 'neighbourhood', nodeId: proc.id, hops: 6, direction: 'both' }, 7);
    expect(capped.ids.size).toBeLessThanOrEqual(7);
    expect(capped.truncated).toBe(true);
  });
});

describe('restrictFiltered', () => {
  it('keeps only edges inside the selection and rebuilds the neighbour maps', () => {
    const ids = new Set([...filtered.nodeIds].slice(0, 40));
    const restricted = restrictFiltered(filtered, ids);
    expect(restricted.nodeIds).toBe(ids);
    for (const e of restricted.edges) {
      expect(ids.has(e.from) && ids.has(e.to)).toBe(true);
      expect(restricted.down.get(e.from)).toContain(e.to);
      expect(restricted.up.get(e.to)).toContain(e.from);
    }
    expect(restricted.edges.length).toBeLessThan(filtered.edges.length);
  });

  it('has an empty counterpart for the overview', () => {
    expect(EMPTY_FILTERED.nodeIds.size).toBe(0);
    expect(EMPTY_FILTERED.edges).toHaveLength(0);
  });
});

describe('expandAllToggles', () => {
  it('expands every schema present in the selection', () => {
    const ids = new Set([...filtered.nodeIds].filter((id) => index.nodeById.get(id)?.schema !== 's2'));
    expect(expandAllToggles(index, ids)).toEqual(new Map([['s0', true], ['s1', true]]));
  });
});
