/**
 * Seeded synthetic lineage graphs for the viewer benchmark. Deterministic for a given seed.
 *   - SMALL_SPEC (default): 2,000 nodes, 4,000 edges, 12 schemas (lineage.md section 9 budget)
 *   - LARGE_SPEC: 20,000 nodes, 60,000 edges, 40 schemas (lineage-platform.md M9 budget)
 *
 *   node packages/lineage-viewer/bench/generate.ts [out.json] [seed] [small|large]
 */
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export interface GraphSpec {
  nodes: number;
  edges: number;
  schemas: number;
}

export const SMALL_SPEC: GraphSpec = { nodes: 2000, edges: 4000, schemas: 12 };
export const LARGE_SPEC: GraphSpec = { nodes: 20_000, edges: 60_000, schemas: 40 };

export const BENCH_NODES = SMALL_SPEC.nodes;
export const BENCH_EDGES = SMALL_SPEC.edges;
export const BENCH_SCHEMAS = SMALL_SPEC.schemas;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kind = 'reads' | 'writes' | 'calls' | 'fk';
interface Node {
  id: string;
  type: 'table' | 'view' | 'procedure';
  schema: string;
  name: string;
  parseStatus?: 'ok' | 'partial' | 'failed';
  parseIssues?: { code: string; message: string }[];
}
interface Edge {
  id: string;
  from: string;
  to: string;
  kind: Kind;
  source: 'parsed' | 'catalog';
}

export function generateGraph(seed = 1, spec: GraphSpec = SMALL_SPEC): Record<string, unknown> {
  const rand = mulberry32(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T;
  const schemas = Array.from(
    { length: spec.schemas },
    (_, i) => `s${String(i + 1).padStart(2, '0')}`,
  );

  const nodes: Node[] = [];
  for (let i = 0; i < spec.nodes; i++) {
    const schema = schemas[i % spec.schemas] as string;
    // Offset by the round number so every schema gets all three types whatever the schema count.
    const r = (i + Math.floor(i / spec.schemas)) % 20;
    const type = r < 10 ? 'table' : r < 13 ? 'view' : 'procedure';
    const name = `${type === 'table' ? 'tbl' : type === 'view' ? 'vw' : 'usp'}_${String(i).padStart(4, '0')}`;
    const node: Node = { id: `[${schema}].[${name}]`, type, schema, name };
    if (type !== 'table') {
      const p = rand();
      node.parseStatus = p < 0.92 ? 'ok' : p < 0.98 ? 'partial' : 'failed';
      if (node.parseStatus !== 'ok') {
        node.parseIssues = [
          node.parseStatus === 'partial'
            ? { code: 'dynamic_sql', message: 'Dynamic SQL is not followed.' }
            : { code: 'parse_error', message: 'Could not parse the statement.' },
        ];
      }
    }
    nodes.push(node);
  }
  const tables = nodes.filter((n) => n.type === 'table');
  const views = nodes.filter((n) => n.type === 'view');
  const procs = nodes.filter((n) => n.type === 'procedure');
  const modules = [...views, ...procs];
  const bySchema = new Map<string, { tables: Node[]; modules: Node[] }>();
  for (const s of schemas) {
    bySchema.set(s, {
      tables: tables.filter((n) => n.schema === s),
      modules: modules.filter((n) => n.schema === s),
    });
  }
  // 85% of edges stay inside a schema (clustered like real databases), 15% cross schemas.
  const near = (n: Node, pool: 'tables' | 'modules', all: Node[]): Node =>
    rand() < 0.85
      ? pick((bySchema.get(n.schema) as { tables: Node[]; modules: Node[] })[pool])
      : pick(all);

  const edges = new Map<string, Edge>();
  const add = (kind: Kind, from: Node, to: Node, source: 'parsed' | 'catalog'): void => {
    if (from.id === to.id) return;
    const id = `${kind}:${from.id}->${to.id}`;
    if (!edges.has(id)) edges.set(id, { id, from: from.id, to: to.id, kind, source });
  };
  while (edges.size < spec.edges) {
    const x = rand();
    if (x < 0.5) {
      const m = pick(modules);
      add('reads', near(m, 'tables', tables), m, 'parsed');
    } else if (x < 0.7) {
      const p = pick(procs);
      add('writes', p, near(p, 'tables', tables), 'parsed');
    } else if (x < 0.85) {
      const p = pick(procs);
      add('calls', p, near(p, 'modules', procs), 'parsed');
    } else {
      const t = pick(tables);
      add('fk', t, near(t, 'tables', tables), 'catalog');
    }
  }

  const count = (t: Node['type']): number => nodes.filter((n) => n.type === t).length;
  const status = (s: string): number => nodes.filter((n) => n.parseStatus === s).length;
  return {
    schemaVersion: 1,
    meta: {
      toolVersion: '0.0.0-bench',
      scannedAt: '2026-12-01T00:00:00+00:00',
      serverVersionHash: createHash('sha256').update(`bench-server-${seed}`).digest('hex'),
      databaseHash: createHash('sha256').update(`bench-db-${seed}`).digest('hex'),
      objectCounts: {
        tables: count('table'),
        views: count('view'),
        procedures: count('procedure'),
        functions: 0,
      },
      parseSummary: { ok: status('ok'), partial: status('partial'), failed: status('failed') },
    },
    nodes,
    edges: [...edges.values()],
    rules: [],
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const out = process.argv[2] ?? 'bench-graph.json';
  const seed = Number(process.argv[3] ?? 1);
  const graph = generateGraph(seed, process.argv[4] === 'large' ? LARGE_SPEC : SMALL_SPEC);
  writeFileSync(out, JSON.stringify(graph));
  console.log(
    `wrote ${out}: ${(graph.nodes as unknown[]).length} nodes, ${(graph.edges as unknown[]).length} edges`,
  );
}
