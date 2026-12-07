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
});

