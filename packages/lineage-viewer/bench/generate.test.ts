import { describe, expect, it } from 'vitest';
import { parseLineageGraph } from '../src/parse';
import { BENCH_EDGES, BENCH_NODES, BENCH_SCHEMAS, LARGE_SPEC, generateGraph } from './generate';

describe('bench graph generator', () => {
  const graph = generateGraph(1);

  it('has the documented size and passes the LineageGraph schema', () => {
    expect((graph.nodes as unknown[]).length).toBe(BENCH_NODES);
    expect((graph.edges as unknown[]).length).toBe(BENCH_EDGES);
    const schemas = new Set((graph.nodes as { schema: string }[]).map((n) => n.schema));
    expect(schemas.size).toBe(BENCH_SCHEMAS);
    const out = parseLineageGraph(JSON.stringify(graph));
    expect(out.ok, out.ok ? '' : out.errors.join('\n')).toBe(true);
  });

  it('is deterministic per seed and differs across seeds', () => {
    expect(JSON.stringify(generateGraph(1))).toBe(JSON.stringify(graph));
    expect(JSON.stringify(generateGraph(2))).not.toBe(JSON.stringify(graph));
  });

  it('generates the 20,000 node / 60,000 edge / 40 schema graph for the M9 bench and it validates', () => {
    const large = generateGraph(1, LARGE_SPEC);
    expect((large.nodes as unknown[]).length).toBe(20_000);
    expect((large.edges as unknown[]).length).toBe(60_000);
    expect(new Set((large.nodes as { schema: string }[]).map((n) => n.schema)).size).toBe(40);
    const out = parseLineageGraph(JSON.stringify(large));
    expect(out.ok, out.ok ? '' : out.errors.slice(0, 3).join('\n')).toBe(true);
  }, 30_000);
});
