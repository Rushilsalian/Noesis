import { describe, expect, it } from 'vitest';
import { goldenGraph } from '../../shared/src/__fixtures__/lineage-golden';
import { describeRelations } from './detail';
import { buildIndex } from './model';

const index = buildIndex(goldenGraph);

describe('describeRelations', () => {
  it('lists reads and writes for a procedure', () => {
    const sections = describeRelations(index, '[dbo].[usp_archive]');
    const reads = sections.find((s) => s.key === 'reads');
    const writes = sections.find((s) => s.key === 'writes');
    expect(reads?.items.map((i) => i.id)).toEqual(['[dbo].[orders]']);
    expect(reads?.items[0]?.columns).toEqual(['id', 'total']);
    expect(writes?.items.map((i) => i.id)).toEqual(['[dbo].[order_archive]']);
  });

  it('lists the reverse direction for a table and omits empty sections', () => {
    const sections = describeRelations(index, '[dbo].[orders]');
    expect(sections.map((s) => s.key)).toEqual(['read-by']);
  });
});
