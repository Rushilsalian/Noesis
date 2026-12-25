import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadGraph, type GraphIndex } from '../src/graph';

export const CLI_FIXTURE = path.resolve(__dirname, '../../lineage-cli/tests/fixtures/expected/lineage.json');

export function fixtureText(): string {
  return readFileSync(CLI_FIXTURE, 'utf8');
}

export function indexFrom(text: string): GraphIndex {
  const result = loadGraph(text);
  if (!result.ok) throw new Error(result.error);
  return result.index;
}

/** A small hand-written graph with `source` fields and column edges. */
export function smallGraphText(): string {
  const node = (id: string, type: string, extra: Record<string, unknown> = {}): Record<string, unknown> => {
    const parts = id.split('].[').map((p) => p.replace(/^\[|\]$/g, ''));
    return { id, type, schema: parts[parts.length - 2], name: parts[parts.length - 1], ...extra };
  };
  const edge = (kind: string, from: string, to: string): Record<string, unknown> => ({
    id: `${kind}:${from}->${to}`,
    from,
    to,
    kind,
    source: 'parsed',
  });
  return JSON.stringify({
    schemaVersion: 1,
    meta: {},
    nodes: [
      node('[dbo].[orders]', 'table', { columns: [{ name: 'Id', dataType: 'int', nullable: false }, { name: 'Total', dataType: 'money', nullable: true }] }),
      node('[dbo].[order_archive]', 'table'),
      node('[dbo].[usp_archive]', 'procedure', { parseStatus: 'ok', source: { file: 'procs/usp_archive.sql', line: 3 } }),
      node('[dbo].[usp_report]', 'procedure', { parseStatus: 'ok', source: { file: 'procs/usp_report.sql', line: 1 } }),
      node('[dbo].[v_totals]', 'view', { parseStatus: 'ok' }),
      node('[reports].[v_totals]', 'view', { parseStatus: 'ok' }),
      node('[dbo].[summary]', 'table'),
    ],
    edges: [
      edge('reads', '[dbo].[orders]', '[dbo].[usp_archive]'),
      edge('writes', '[dbo].[usp_archive]', '[dbo].[order_archive]'),
      edge('reads', '[dbo].[order_archive]', '[dbo].[usp_report]'),
      edge('writes', '[dbo].[usp_report]', '[dbo].[summary]'),
      edge('reads', '[dbo].[orders]', '[dbo].[v_totals]'),
      edge('reads', '[dbo].[summary]', '[reports].[v_totals]'),
      edge('reads', '[dbo].[summary]', '[dbo].[usp_archive]'),
    ],
    columnEdges: [
      { fromNode: '[dbo].[orders]', fromColumn: 'Total', toNode: '[dbo].[v_totals]', toColumn: 'net', kind: 'transform', expression: 'Total * 0.9' },
      { fromNode: '[dbo].[v_totals]', fromColumn: 'net', toNode: '[dbo].[summary]', toColumn: 'amount', kind: 'direct' },
    ],
    rules: [],
  });
}
