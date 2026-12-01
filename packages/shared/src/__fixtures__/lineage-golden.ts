import type { LineageGraph } from '../lineage';

const H1 = 'a'.repeat(64);
const H2 = 'b'.repeat(64);

/** Small hand-written valid graph used as a golden example in tests. */
export const goldenGraph: LineageGraph = {
  schemaVersion: 1,
  meta: {
    toolVersion: '0.1.0',
    scannedAt: '2026-12-01T10:00:00Z',
    serverVersionHash: H1,
    databaseHash: H2,
    objectCounts: { tables: 2, views: 0, procedures: 1, functions: 0 },
    parseSummary: { ok: 1, partial: 0, failed: 0 },
  },
  nodes: [
    {
      id: '[dbo].[orders]',
      type: 'table',
      schema: 'dbo',
      name: 'Orders',
      columns: [
        { name: 'Id', dataType: 'int', nullable: false },
        { name: 'Total', dataType: 'decimal(18,2)', nullable: true },
      ],
      rowCount: 1200,
    },
    { id: '[dbo].[order_archive]', type: 'table', schema: 'dbo', name: 'Order_Archive' },
    {
      id: '[dbo].[usp_archive]',
      type: 'procedure',
      schema: 'dbo',
      name: 'usp_Archive',
      parseStatus: 'ok',
    },
    { id: '[other].[db].[dbo].[remote]', type: 'external', schema: 'dbo', name: 'remote' },
  ],
  edges: [
    {
      id: 'reads:[dbo].[orders]->[dbo].[usp_archive]',
      from: '[dbo].[orders]',
      to: '[dbo].[usp_archive]',
      kind: 'reads',
      columns: ['id', 'total'],
      source: 'parsed',
    },
    {
      id: 'writes:[dbo].[usp_archive]->[dbo].[order_archive]',
      from: '[dbo].[usp_archive]',
      to: '[dbo].[order_archive]',
      kind: 'writes',
      source: 'parsed',
    },
  ],
  rules: [
    {
      nodeId: '[dbo].[usp_archive]',
      kind: 'filter',
      sql: 'total > 100',
      tables: ['[dbo].[orders]'],
      columns: ['total'],
      statementIndex: 0,
    },
  ],
};
