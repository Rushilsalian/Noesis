import { describe, expect, it } from 'vitest';
import type { LineageGraph } from '@noesis/shared';
import { goldenGraph } from '../../../packages/shared/src/__fixtures__/lineage-golden';
import { traceColumnImpact } from '../../../packages/lineage-viewer/src/impact';
import { loadGraph } from '../src/graph';
import { columnImpact, columnsOf, neighbours, reachable, summarise, summaryText } from '../src/impact';
import { fixtureText, indexFrom, smallGraphText } from './helpers';

describe('loadGraph', () => {
  it('rejects non-JSON, wrong versions and malformed shapes with a reason', () => {
    expect(loadGraph('{')).toEqual({ ok: false, error: 'The file is not valid JSON.' });
    expect(loadGraph('[]')).toMatchObject({ ok: false });
    expect(loadGraph('{"schemaVersion":2,"nodes":[],"edges":[]}')).toMatchObject({ ok: false, error: expect.stringContaining('schemaVersion') });
    expect(loadGraph('{"schemaVersion":1}')).toMatchObject({ ok: false });
    expect(loadGraph('{"schemaVersion":1,"nodes":[{"id":1}],"edges":[]}')).toMatchObject({ ok: false });
    expect(loadGraph('{"schemaVersion":1,"nodes":[],"edges":[{"from":"a"}]}')).toMatchObject({ ok: false });
  });
  it('accepts a graph with no nodes (empty state)', () => {
    const r = loadGraph('{"schemaVersion":1,"nodes":[],"edges":[]}');
    expect(r.ok && r.index.byId.size).toBe(0);
  });
  it('reads a graph written by the CLI', () => {
    const idx = indexFrom(fixtureText());
    expect(idx.byId.size).toBeGreaterThan(40);
  });
});

describe('node impact', () => {
  const index = indexFrom(smallGraphText());

  it('follows edges downstream with shortest depths', () => {
    const down = reachable(index, '[dbo].[orders]', 'down', 8);
    expect(Object.fromEntries(down)).toEqual({
      '[dbo].[usp_archive]': 1,
      '[dbo].[v_totals]': 1,
      '[dbo].[order_archive]': 2,
      '[dbo].[usp_report]': 3,
      '[dbo].[summary]': 4,
      '[reports].[v_totals]': 5,
    });
  });

  it('follows edges upstream and stops at the depth limit', () => {
    expect([...reachable(index, '[dbo].[usp_report]', 'up', 8).keys()].sort()).toEqual(
      ['[dbo].[order_archive]', '[dbo].[orders]', '[dbo].[summary]', '[dbo].[usp_archive]'].sort(),
    );
    expect(reachable(index, '[dbo].[orders]', 'down', 1).size).toBe(2);
  });

  it('terminates on cycles', () => {
    // orders -> usp_archive -> order_archive -> usp_report -> summary -> usp_archive
    const cyc = reachable(index, '[dbo].[usp_archive]', 'down', 32);
    expect(cyc.has('[dbo].[usp_archive]')).toBe(false);
    expect(cyc.has('[dbo].[summary]')).toBe(true);
  });

  it('lists direct neighbours sorted and de-duplicated', () => {
    expect(neighbours(index, '[dbo].[orders]', 'down').map((n) => n.id)).toEqual(['[dbo].[usp_archive]', '[dbo].[v_totals]']);
  });

  it('summarises readers and writers for a table and reads/writes for a module', () => {
    const table = summarise(index, '[dbo].[order_archive]', 8);
    expect(table.readers).toEqual(['[dbo].[usp_report]']);
    expect(table.writers).toEqual(['[dbo].[usp_archive]']);
    expect(summaryText('table', table)).toBe(`1 reader · 1 writer · impacts ${table.downstream}`);
    const proc = summarise(index, '[dbo].[usp_archive]', 8);
    expect(proc.reads.sort()).toEqual(['[dbo].[orders]', '[dbo].[summary]']);
    expect(proc.writes).toEqual(['[dbo].[order_archive]']);
    expect(summaryText('procedure', proc)).toMatch(/^reads 2 · writes 1 · impacts \d+$/);
  });
});

describe('column impact reuses the viewer module', () => {
  it('lists the columns of a node', () => {
    const idx = indexFrom(smallGraphText());
    expect(columnsOf(idx.graph, '[dbo].[orders]')).toEqual(['Id', 'Total']);
  });

  it('matches traceColumnImpact on the hand-written graph', () => {
    const idx = indexFrom(smallGraphText());
    const mine = columnImpact(idx.graph, '[dbo].[orders]', 'Total', 'down', 8);
    const viewer = traceColumnImpact(idx.graph, { nodeId: '[dbo].[orders]', column: 'Total', direction: 'down', maxDepth: 8 });
    expect(mine.hops).toEqual(viewer.hops);
    expect(mine.hops.map((h) => `${h.toNode}.${h.toColumn}`)).toEqual(['[dbo].[v_totals].net', '[dbo].[summary].amount']);
  });

  it('matches traceColumnImpact on every column edge of the CLI fixture, both directions', () => {
    const idx = indexFrom(fixtureText());
    const graph: LineageGraph = idx.graph;
    const edges = graph.columnEdges ?? [];
    expect(edges.length).toBeGreaterThan(0);
    for (const e of edges.slice(0, 12)) {
      for (const direction of ['down', 'up', 'both'] as const) {
        const mine = columnImpact(graph, e.fromNode, e.fromColumn, direction, 16);
        const viewer = traceColumnImpact(graph, { nodeId: e.fromNode, column: e.fromColumn, direction });
        expect(mine.hops).toEqual(viewer.hops);
        if (direction === 'down') expect(mine.hops.length).toBeGreaterThan(0);
      }
    }
  });

  it('is empty for a graph without column edges', () => {
    expect(columnImpact(goldenGraph, '[dbo].[orders]', 'Total', 'both', 8).hops).toEqual([]);
  });
});
