import type { LineageEdge, LineageGraph, LineageNode } from '@noesis/shared';

/** The extension reads files up to this size; the CLI caps its own output well below it. */
export const MAX_GRAPH_BYTES = 50 * 1024 * 1024;

export interface GraphIndex {
  graph: LineageGraph;
  byId: ReadonlyMap<string, LineageNode>;
  /** Lower-cased id suffixes (`name`, `schema.name`, `db.schema.name`) to node ids. */
  bySuffix: ReadonlyMap<string, readonly string[]>;
  /** Nodes with a `source` field, keyed by the normalised source file. */
  bySourceFile: ReadonlyMap<string, readonly LineageNode[]>;
  /** Edge-direction adjacency: `down` follows edge.from -> edge.to, `up` follows edge.to -> edge.from. */
  down: ReadonlyMap<string, readonly LineageEdge[]>;
  up: ReadonlyMap<string, readonly LineageEdge[]>;
}

export type LoadResult = { ok: true; index: GraphIndex } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Splits `[a].[b]` into `['a', 'b']`; `]]` inside brackets is an escaped `]`. Returns null when malformed. */
export function parseNodeId(id: string): string[] | null {
  const parts: string[] = [];
  let i = 0;
  while (i < id.length) {
    if (id[i] !== '[') return null;
    i++;
    let part = '';
    for (;;) {
      if (i >= id.length) return null;
      const ch = id[i] as string;
      if (ch === ']') {
        if (id[i + 1] === ']') {
          part += ']';
          i += 2;
          continue;
        }
        i++;
        break;
      }
      part += ch;
      i++;
    }
    parts.push(part);
    if (i < id.length) {
      if (id[i] !== '.') return null;
      i++;
    }
  }
  return parts.length > 0 ? parts : null;
}

/** Forward slashes, no leading `./`, lower case: the key used to compare file paths. */
export function normalisePath(p: string): string {
  let out = p.replaceAll('\\', '/');
  while (out.startsWith('./')) out = out.slice(2);
  return out.toLowerCase();
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** Reads the JSON text of a lineage.json. The viewer does the full schema validation; this checks the shape the extension relies on. */
export function loadGraph(text: string): LoadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  if (!isRecord(raw)) return { ok: false, error: 'The file must contain a JSON object.' };
  if (raw['schemaVersion'] !== 1) {
    return { ok: false, error: `Unsupported schemaVersion ${JSON.stringify(raw['schemaVersion'])}; this version reads 1.` };
  }
  const { nodes, edges } = raw;
  if (!Array.isArray(nodes) || !Array.isArray(edges)) {
    return { ok: false, error: 'The file has no "nodes" and "edges" lists.' };
  }

  const byId = new Map<string, LineageNode>();
  const bySuffix = new Map<string, string[]>();
  const bySourceFile = new Map<string, LineageNode[]>();
  for (const candidate of nodes as unknown[]) {
    if (!isRecord(candidate) || typeof candidate['id'] !== 'string' || typeof candidate['type'] !== 'string') {
      return { ok: false, error: 'A node is missing its "id" or "type".' };
    }
    const node = candidate as unknown as LineageNode;
    byId.set(node.id, node);
    const parts = parseNodeId(node.id);
    if (parts) {
      for (let n = 1; n <= parts.length; n++) {
        push(bySuffix, parts.slice(parts.length - n).join('.').toLowerCase(), node.id);
      }
    }
    if (isRecord(node.source) && typeof node.source.file === 'string' && typeof node.source.line === 'number') {
      push(bySourceFile, normalisePath(node.source.file), node);
    }
  }

  const down = new Map<string, LineageEdge[]>();
  const up = new Map<string, LineageEdge[]>();
  for (const candidate of edges as unknown[]) {
    if (
      !isRecord(candidate) ||
      typeof candidate['from'] !== 'string' ||
      typeof candidate['to'] !== 'string' ||
      typeof candidate['kind'] !== 'string'
    ) {
      return { ok: false, error: 'An edge is missing its "from", "to" or "kind".' };
    }
    const edge = candidate as unknown as LineageEdge;
    if (edge.from === edge.to) continue;
    push(down, edge.from, edge);
    push(up, edge.to, edge);
  }

  const graph = raw as unknown as LineageGraph;
  return { ok: true, index: { graph, byId, bySuffix, bySourceFile, down, up } };
}
