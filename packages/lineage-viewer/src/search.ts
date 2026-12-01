import type { LineageNode } from '@noesis/shared';
import type { GraphIndex, SearchKey } from './model';

export interface SearchResult {
  id: string;
  node: LineageNode;
  score: number;
}

function scoreKey(q: string, tokens: readonly string[], key: SearchKey): number {
  if (key.name === q) return 100;
  if (key.full === q) return 95;
  if (key.name.startsWith(q)) return 80;
  if (key.full.startsWith(q)) return 70;
  if (key.name.includes(q)) return 60;
  if (key.full.includes(q)) return 50;
  if (key.idLower.includes(q)) return 40;
  if (tokens.length > 1 && tokens.every((t) => key.idLower.includes(t))) return 30;
  return 0;
}

/**
 * Case-insensitive search by name, `schema.name` or id.
 * `allowed` restricts results (for example to nodes passing the filters).
 */
export function searchNodes(
  index: GraphIndex,
  query: string,
  options: { limit?: number; allowed?: ReadonlySet<string> } = {},
): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (q === '') return [];
  const limit = options.limit ?? 20;
  const tokens = q.split(/[\s.]+/).filter((t) => t !== '');
  const hits: { id: string; score: number; name: string }[] = [];
  for (const key of index.searchKeys) {
    if (options.allowed && !options.allowed.has(key.id)) continue;
    const score = scoreKey(q, tokens, key);
    if (score > 0) hits.push({ id: key.id, score, name: key.name });
  }
  hits.sort((a, b) => b.score - a.score || a.name.length - b.name.length || a.id.localeCompare(b.id));
  const results: SearchResult[] = [];
  for (const hit of hits.slice(0, limit)) {
    const node = index.nodeById.get(hit.id);
    if (node) results.push({ id: hit.id, node, score: hit.score });
  }
  return results;
}
