import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LineageGraph } from '@noesis/shared';
import { describeRelations } from './detail';
import { buildIndex } from './model';

const graph = LineageGraph.parse(
  JSON.parse(readFileSync(resolve(__dirname, '../../../tools/lineage-cli/tests/fixtures/unused/triggers.json'), 'utf8')),
);
const section = (id: string, key: string) => describeRelations(buildIndex(graph), id).find((s) => s.key === key);

describe('trigger relations', () => {
  it('lists the trigger on its table and names the table wherever the trigger writes', () => {
    expect(section('[dbo].[orders]', 'fires')?.items.map((i) => i.id)).toEqual(['[dbo].[trg_orders]']);
    expect(section('[dbo].[trg_orders]', 'fired-by')?.items.map((i) => i.id)).toEqual(['[dbo].[orders]']);
    expect(section('[dbo].[audit_log]', 'written-by')?.items[0]).toMatchObject({
      id: '[dbo].[trg_orders]',
      note: 'trigger on dbo.orders',
    });
  });

  it('rejects a trigger node without trigger details, and details on any other node', () => {
    const broken = (id: string, trigger: unknown) =>
      LineageGraph.safeParse({ ...graph, nodes: graph.nodes.map((n) => (n.id === id ? { ...n, trigger } : n)) }).success;
    expect(broken('[dbo].[trg_orders]', undefined)).toBe(false);
    expect(broken('[dbo].[orders]', { timing: 'after', events: ['insert'], enabled: true })).toBe(false);
  });
});
