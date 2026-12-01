import { describe, expect, it } from 'vitest';
import { goldenGraph } from '../../shared/src/__fixtures__/lineage-golden';
import { buildIndex } from './model';
import { searchNodes } from './search';

const index = buildIndex(goldenGraph);

describe('searchNodes', () => {
  it('is case-insensitive and ranks exact over prefix over substring', () => {
    const ids = searchNodes(index, 'ORDERS').map((r) => r.id);
    expect(ids[0]).toBe('[dbo].[orders]');
    const partial = searchNodes(index, 'order').map((r) => r.id);
    expect(partial).toContain('[dbo].[orders]');
    expect(partial).toContain('[dbo].[order_archive]');
  });

  it('matches schema.name', () => {
    expect(searchNodes(index, 'dbo.usp_archive')[0]?.id).toBe('[dbo].[usp_archive]');
  });

  it('matches multi-token queries against the id', () => {
    expect(searchNodes(index, 'dbo archive').map((r) => r.id)).toContain('[dbo].[usp_archive]');
  });

  it('returns nothing for empty or unmatched queries', () => {
    expect(searchNodes(index, '   ')).toEqual([]);
    expect(searchNodes(index, 'zzzz')).toEqual([]);
  });

  it('respects limit and the allowed set', () => {
    expect(searchNodes(index, 'o', { limit: 1 })).toHaveLength(1);
    const allowed = new Set(['[dbo].[order_archive]']);
    expect(searchNodes(index, 'order', { allowed }).map((r) => r.id)).toEqual(['[dbo].[order_archive]']);
  });
});
