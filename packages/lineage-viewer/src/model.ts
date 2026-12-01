import type { LineageEdge, LineageGraph, LineageNode, LineageRule } from '@noesis/shared';

/**
 * Cluster key used for nodes of type `external`. A private-use character keeps it from ever equal to a
 * real schema name (a schema may legitimately be called "(external)").
 */
export const EXTERNAL_CLUSTER = 'external';

/** Human-readable cluster name. */
export function clusterLabel(key: string): string {
  return key === EXTERNAL_CLUSTER ? '(external)' : key;
}

export function clusterKeyOf(node: Pick<LineageNode, 'type' | 'schema'>): string {
  return node.type === 'external' ? EXTERNAL_CLUSTER : node.schema;
}

export interface SearchKey {
  id: string;
  /** Lower-cased object name. */
  name: string;
  /** Lower-cased `schema.name`. */
  full: string;
  /** Lower-cased node id. */
  idLower: string;
}

export interface GraphIndex {
  graph: LineageGraph;
  /** Cheap content hash; part of layout cache keys. */
  sha: string;
  nodeById: ReadonlyMap<string, LineageNode>;
  outEdges: ReadonlyMap<string, readonly LineageEdge[]>;
  inEdges: ReadonlyMap<string, readonly LineageEdge[]>;
  rulesByNode: ReadonlyMap<string, readonly LineageRule[]>;
  /** Sorted cluster keys present in the graph. */
  schemas: readonly string[];
  searchKeys: readonly SearchKey[];
}

/** FNV-1a 32-bit, hex. Not cryptographic; only used for cache keys. */
export function fnv1a(parts: Iterable<string>): string {
  let h = 0x811c9dc5;
  for (const part of parts) {
    for (let i = 0; i < part.length; i++) {
      h ^= part.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= 0x1f;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

export function buildIndex(graph: LineageGraph): GraphIndex {
  const nodeById = new Map<string, LineageNode>();
  const schemas = new Set<string>();
  const searchKeys: SearchKey[] = [];
  for (const node of graph.nodes) {
    nodeById.set(node.id, node);
    schemas.add(clusterKeyOf(node));
    const name = node.name.toLowerCase();
    searchKeys.push({
      id: node.id,
      name,
      full: `${node.schema.toLowerCase()}.${name}`,
      idLower: node.id.toLowerCase(),
    });
  }
  const outEdges = new Map<string, LineageEdge[]>();
  const inEdges = new Map<string, LineageEdge[]>();
  for (const edge of graph.edges) {
    push(outEdges, edge.from, edge);
    push(inEdges, edge.to, edge);
  }
  const rulesByNode = new Map<string, LineageRule[]>();
  for (const rule of graph.rules) push(rulesByNode, rule.nodeId, rule);

  const sha = fnv1a([
    String(graph.nodes.length),
    String(graph.edges.length),
    graph.meta.scannedAt,
    graph.meta.databaseHash,
    ...graph.nodes.map((n) => n.id),
  ]);

  return {
    graph,
    sha,
    nodeById,
    outEdges,
    inEdges,
    rulesByNode,
    schemas: [...schemas].sort((a, b) => a.localeCompare(b)),
    searchKeys,
  };
}
