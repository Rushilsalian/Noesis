import type { LineageEdge, LineageGraph, LineageNode } from '@noesis/shared';

const HASH = 'a'.repeat(64);

/** Deterministic synthetic graph for tests: tables and procedures spread over schemas. */
export function makeGraph(options: { tables: number; procs: number; schemas: number }): LineageGraph {
  let seed = 7;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const nodes: LineageNode[] = [];
  const edges: LineageEdge[] = [];
  const seen = new Set<string>();
  const addEdge = (kind: LineageEdge['kind'], from: string, to: string): void => {
    const id = `${kind}:${from}->${to}`;
    if (from === to || seen.has(id)) return;
    seen.add(id);
    edges.push({ id, from, to, kind, source: 'parsed' });
  };
  const tables: string[] = [];
  for (let i = 0; i < options.tables; i++) {
    const schema = `s${i % options.schemas}`;
    const id = `[${schema}].[table${i}]`;
    nodes.push({ id, type: 'table', schema, name: `Table${i}` });
    tables.push(id);
  }
  for (let i = 0; i < options.procs; i++) {
    const schema = `s${i % options.schemas}`;
    const id = `[${schema}].[usp_${i}]`;
    nodes.push({ id, type: 'procedure', schema, name: `usp_${i}`, parseStatus: i % 5 === 0 ? 'partial' : 'ok' });
    for (let k = 0; k < 2; k++) addEdge('reads', tables[Math.floor(rnd() * tables.length)] ?? id, id);
    addEdge('writes', id, tables[Math.floor(rnd() * tables.length)] ?? id);
  }
  return {
    schemaVersion: 1,
    meta: {
      toolVersion: 'test',
      scannedAt: '2026-12-01T10:00:00Z',
      serverVersionHash: HASH,
      databaseHash: HASH,
      objectCounts: { tables: options.tables, views: 0, procedures: options.procs, functions: 0 },
      parseSummary: { ok: options.procs, partial: 0, failed: 0 },
    },
    nodes,
    edges,
    rules: [],
  };
}
