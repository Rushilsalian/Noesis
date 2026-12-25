import { describe, expect, it } from 'vitest';
import type { LineageGraph } from '@noesis/shared';
import { goldenGraph } from '../../shared/src/__fixtures__/lineage-golden';
import { listImpactColumns, traceColumnImpact } from './impact';

const sampleGraph: LineageGraph = {
  ...structuredClone(goldenGraph),
  nodes: [
    ...goldenGraph.nodes,
    {
      id: '[dbo].[v_order_totals]',
      type: 'view',
      schema: 'dbo',
      name: 'v_order_totals',
      parseStatus: 'ok',
    },
    {
      id: '[dbo].[v_exec_summary]',
      type: 'view',
      schema: 'dbo',
      name: 'v_exec_summary',
      parseStatus: 'ok',
    },
  ],
  columnEdges: [
    {
      fromNode: '[dbo].[orders]',
      fromColumn: 'Total',
      toNode: '[dbo].[v_order_totals]',
      toColumn: 'net_total',
      kind: 'transform',
      expression: 'Total * 1.1',
    },
    {
      fromNode: '[dbo].[v_order_totals]',
      fromColumn: 'net_total',
      toNode: '[dbo].[v_exec_summary]',
      toColumn: 'gross_revenue',
      kind: 'aggregate',
      expression: 'SUM(net_total)',
    },
    {
      fromNode: '[dbo].[orders]',
      fromColumn: 'Id',
      toNode: '[dbo].[order_archive]',
      toColumn: 'Id',
      kind: 'direct',
    },
  ],
};

describe('traceColumnImpact', () => {
  it('traces multi-hop downstream column impact and summary counts', () => {
    const res = traceColumnImpact(sampleGraph, {
      nodeId: '[dbo].[orders]',
      column: 'total',
      direction: 'down',
    });
    expect([...res.affectedNodeIds]).toEqual(['[dbo].[v_order_totals]', '[dbo].[v_exec_summary]']);
    expect(res.hops.map((h) => [h.depth, h.toNode, h.toColumn, h.kind])).toEqual([
      [1, '[dbo].[v_order_totals]', 'net_total', 'transform'],
      [2, '[dbo].[v_exec_summary]', 'gross_revenue', 'aggregate'],
    ]);
    expect(res.summary).toEqual({
      nodesCount: 2,
      columnsCount: 2,
      directCount: 0,
      transformCount: 1,
      aggregateCount: 1,
    });
  });

  it('traces upstream origins and handles cycles without infinite recursion', () => {
    const cyclic: LineageGraph = {
      ...sampleGraph,
      columnEdges: [
        ...(sampleGraph.columnEdges ?? []),
        {
          fromNode: '[dbo].[v_exec_summary]',
          fromColumn: 'gross_revenue',
          toNode: '[dbo].[orders]',
          toColumn: 'Total',
          kind: 'direct',
        },
      ],
    };
    const up = traceColumnImpact(cyclic, {
      nodeId: '[dbo].[v_exec_summary]',
      column: 'gross_revenue',
      direction: 'up',
    });
    expect(up.affectedNodeIds.has('[dbo].[v_order_totals]')).toBe(true);
    expect(up.affectedNodeIds.has('[dbo].[orders]')).toBe(true);
  });

  it('collects available columns from both schema metadata and columnEdges', () => {
    expect(listImpactColumns(sampleGraph, '[dbo].[v_order_totals]')).toEqual(['net_total']);
    expect(listImpactColumns(sampleGraph, '[dbo].[orders]')).toEqual(['Id', 'Total']);
  });

  it('follows parameter hops and reports via', () => {
    const node = (name: string, type: 'table' | 'procedure'): LineageGraph['nodes'][number] =>
      type === 'table'
        ? { id: `[dbo].[${name}]`, type, schema: 'dbo', name }
        : { id: `[dbo].[${name}]`, type, schema: 'dbo', name, parseStatus: 'ok' };
    const graph: LineageGraph = {
      ...structuredClone(goldenGraph),
      nodes: [
        node('src', 'table'),
        node('dst', 'table'),
        node('caller', 'procedure'),
        node('callee', 'procedure'),
      ],
      edges: [],
      rules: [],
      columnEdges: [
        {
          fromNode: '[dbo].[src]',
          fromColumn: 'col',
          toNode: '[dbo].[callee]',
          toColumn: '@p',
          toRole: 'parameter',
          kind: 'direct',
          via: ['[dbo].[caller]:@x'],
        },
        {
          fromNode: '[dbo].[callee]',
          fromColumn: '@p',
          fromRole: 'parameter',
          toNode: '[dbo].[dst]',
          toColumn: 'c',
          kind: 'transform',
          expression: '@p + 1',
        },
      ],
    };
    const down = traceColumnImpact(graph, { nodeId: '[dbo].[src]', column: 'col' });
    expect(down.hops.map((h) => `${h.toNode}.${h.toColumn}`)).toEqual([
      '[dbo].[callee].@p',
      '[dbo].[dst].c',
    ]);
    expect(down.hops[0]).toMatchObject({ toRole: 'parameter', via: ['[dbo].[caller]:@x'] });
    expect(down.hops[1]?.fromRole).toBe('parameter');
    expect(down.summary.transformCount).toBe(1);

    const up = traceColumnImpact(graph, {
      nodeId: '[dbo].[dst]',
      column: 'c',
      direction: 'up',
    });
    expect(up.hops.map((h) => `${h.toNode}.${h.toColumn}`)).toEqual([
      '[dbo].[callee].@p',
      '[dbo].[src].col',
    ]);

    const fromParam = traceColumnImpact(graph, { nodeId: '[dbo].[callee]', column: '@p' });
    expect(fromParam.hops).toHaveLength(1);
  });
});
