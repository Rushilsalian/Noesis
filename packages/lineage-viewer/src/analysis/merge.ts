import { LINEAGE_MAX_SOURCES, LineageGraph } from '@noesis/shared';
import { LINEAGE_MAX_FOREIGN_KEYS } from '@noesis/shared';
import type { ColumnLineageEdge, LineageEdge, LineageForeignKey, LineageMeta, LineageNode, LineageRule } from '@noesis/shared';
import { AnalysisInputError, cmp, graphDialect, nodeIdOf, sha256Hex, sortedStrings, splitObjectName } from './common';

/**
 * Port of `noesis_lineage/merge.py`. Local ids `[schema].[name]` become `[alias].[schema].[name]`; an alias may hold
 * one dot (`server.db`), giving a 4-part id. Scanner stubs that match a rewritten id are replaced by the real node.
 */

export const MAX_ALIAS_LENGTH = 120;

export interface MergeInput {
  graph: LineageGraph;
  alias: string;
}

/** `salesdb` -> `['salesdb']`; `srv2.crm` -> `['srv2', 'crm']`. */
export function parseAlias(alias: string): string[] {
  if (alias.length === 0 || [...alias].length > MAX_ALIAS_LENGTH) {
    throw new AnalysisInputError(`alias must be 1-${MAX_ALIAS_LENGTH} characters: '${alias}'`);
  }
  const parts = alias.split('.');
  if (parts.length > 2 || parts.some((p) => p.trim() === '')) {
    throw new AnalysisInputError(
      `alias '${alias}' must be a name or server.database (at most one dot, no empty part)`,
    );
  }
  return parts;
}

function remapVia(entry: string, idMap: ReadonlyMap<string, string>): string {
  const at = entry.lastIndexOf(':@');
  if (at < 0) return entry;
  const node = entry.slice(0, at);
  const mapped = idMap.get(node);
  return mapped !== undefined ? `${mapped}:@${entry.slice(at + 2)}` : entry;
}

function cmpList(a: readonly string[], b: readonly string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const d = cmp(a[i] as string, b[i] as string);
    if (d !== 0) return d;
  }
  return a.length - b.length;
}

/** Same order as `foreign_key_sort_key` in the CLI. */
function cmpForeignKey(a: LineageForeignKey, b: LineageForeignKey): number {
  return (
    cmp(a.name ?? '', b.name ?? '') ||
    cmpList(a.columns, b.columns) ||
    cmpList(a.refColumns ?? [], b.refColumns ?? [])
  );
}

function countObjects(c: LineageMeta['objectCounts']): number {
  return c.tables + c.views + c.procedures + c.functions + (c.triggers ?? 0);
}

/** Merges `(graph, alias)` pairs. Throws {@link AnalysisInputError} on bad aliases or unmergeable ids. */
export async function mergeGraphs(inputs: readonly MergeInput[]): Promise<LineageGraph> {
  if (inputs.length === 0) throw new AnalysisInputError('merge needs at least one input');
  if (inputs.length > LINEAGE_MAX_SOURCES) {
    throw new AnalysisInputError(`merge supports at most ${LINEAGE_MAX_SOURCES} inputs`);
  }

  const aliasParts: string[][] = [];
  const seenAliases = new Map<string, string>();
  for (const { alias } of inputs) {
    const parts = parseAlias(alias);
    const key = parts.join('.').toLowerCase();
    const prior = seenAliases.get(key);
    if (prior !== undefined) {
      throw new AnalysisInputError(
        `duplicate alias '${alias}' (already used as '${prior}'); aliases are compared case-insensitively`,
      );
    }
    seenAliases.set(key, alias);
    aliasParts.push(parts);
  }

  // Pass 1: rewrite ids of every non-external node.
  const idMaps: Map<string, string>[] = [];
  const realIds = new Set<string>();
  inputs.forEach(({ graph, alias }, i) => {
    const parts = aliasParts[i] as string[];
    const idMap = new Map<string, string>();
    for (const n of graph.nodes) {
      if (n.type === 'external') continue;
      const local = splitObjectName(n.id);
      if (parts.length + local.length > 4) {
        throw new AnalysisInputError(
          `${n.id} from '${alias}' would need ${parts.length + local.length} id parts; ` +
            'ids allow at most 4 (is the input already merged?)',
        );
      }
      const newId = nodeIdOf(...parts, ...local);
      idMap.set(n.id, newId);
      realIds.add(newId);
    }
    idMaps.push(idMap);
  });

  // Pass 2: stubs keep their id (a matching real node replaces them below).
  inputs.forEach(({ graph }, i) => {
    for (const n of graph.nodes) if (n.type === 'external') (idMaps[i] as Map<string, string>).set(n.id, n.id);
  });

  const nodes = new Map<string, LineageNode>();
  const edges = new Map<string, LineageEdge>();
  const colEdges = new Map<string, ColumnLineageEdge>();
  const rules: LineageRule[] = [];
  const mapId = (idMap: ReadonlyMap<string, string>, id: string): string => idMap.get(id) ?? id;

  inputs.forEach(({ graph, alias }, i) => {
    const parts = aliasParts[i] as string[];
    const idMap = idMaps[i] as Map<string, string>;
    for (const n of graph.nodes) {
      const newId = mapId(idMap, n.id);
      if (n.type === 'external') {
        if (realIds.has(newId) || nodes.has(newId)) continue;
        nodes.set(newId, structuredClone(n));
        continue;
      }
      const node = structuredClone(n);
      node.id = newId;
      if (parts.length === 2) {
        node.server = parts[0] as string;
        node.database = parts[1] as string;
      } else {
        delete node.server;
        node.database = alias;
      }
      nodes.set(newId, node);
    }
    for (const e of graph.edges) {
      const src = mapId(idMap, e.from);
      const dst = mapId(idMap, e.to);
      const eid = `${e.kind}:${src}->${dst}`;
      const existing = edges.get(eid);
      if (existing === undefined) {
        edges.set(eid, { ...structuredClone(e), id: eid, from: src, to: dst });
      } else if (e.columns !== undefined && e.columns.length > 0) {
        const union = new Set([...(existing.columns ?? []), ...e.columns]);
        existing.columns = [...union].sort((x, y) => cmp(x.toLowerCase(), y.toLowerCase()) || cmp(x, y));
      }
      if (existing !== undefined && e.foreignKeys !== undefined) {
        const keys = new Map<string, LineageForeignKey>();
        for (const fk of [...(existing.foreignKeys ?? []), ...e.foreignKeys]) {
          const key = JSON.stringify([fk.name ?? null, fk.columns, fk.refColumns ?? null]);
          if (!keys.has(key)) keys.set(key, structuredClone(fk));
        }
        existing.foreignKeys = [...keys.values()].sort(cmpForeignKey).slice(0, LINEAGE_MAX_FOREIGN_KEYS);
      }
    }
    for (const ce of graph.columnEdges ?? []) {
      const next: ColumnLineageEdge = {
        ...structuredClone(ce),
        fromNode: mapId(idMap, ce.fromNode),
        toNode: mapId(idMap, ce.toNode),
      };
      if (next.via !== undefined) next.via = next.via.map((v) => remapVia(v, idMap));
      const key = JSON.stringify([next.fromNode, next.fromColumn, next.toNode, next.toColumn]);
      if (!colEdges.has(key)) colEdges.set(key, next);
    }
    for (const r of graph.rules) {
      const tables: string[] = [];
      for (const t of r.tables) {
        const mapped = mapId(idMap, t);
        if (!tables.includes(mapped)) tables.push(mapped);
      }
      rules.push({ ...structuredClone(r), nodeId: mapId(idMap, r.nodeId), tables });
    }
  });

  const metas = inputs.map((x) => x.graph.meta);
  let latest = metas[0] as LineageMeta;
  for (const m of metas) if (Date.parse(m.scannedAt) > Date.parse(latest.scannedAt)) latest = m;
  const sum = <K extends string>(pick: (m: LineageMeta) => Record<K, number>, key: K): number =>
    metas.reduce((total, m) => total + pick(m)[key], 0);

  const dialects = new Set(inputs.map((x) => graphDialect(x.graph)));
  const meta: LineageMeta = {
    toolVersion: latest.toolVersion,
    scannedAt: latest.scannedAt,
    serverVersionHash: await sha256Hex(sortedStrings(metas.map((m) => m.serverVersionHash)).join('\n')),
    databaseHash: await sha256Hex(sortedStrings(metas.map((m) => m.databaseHash)).join('\n')),
    objectCounts: {
      tables: sum((m) => m.objectCounts, 'tables'),
      views: sum((m) => m.objectCounts, 'views'),
      procedures: sum((m) => m.objectCounts, 'procedures'),
      functions: sum((m) => m.objectCounts, 'functions'),
    },
    parseSummary: {
      ok: sum((m) => m.parseSummary, 'ok'),
      partial: sum((m) => m.parseSummary, 'partial'),
      failed: sum((m) => m.parseSummary, 'failed'),
    },
  };
  if (metas.some((m) => m.objectCounts.triggers !== undefined)) {
    meta.objectCounts.triggers = metas.reduce((total, m) => total + (m.objectCounts.triggers ?? 0), 0);
  }
  if (dialects.size === 1) meta.dialect = [...dialects][0] as LineageMeta['dialect'] & string;
  meta.inputKind = 'merge';
  meta.sources = inputs.map(({ graph, alias }) => ({
    alias,
    dialect: graphDialect(graph) as NonNullable<LineageMeta['dialect']>,
    databaseHash: graph.meta.databaseHash,
    toolVersion: graph.meta.toolVersion,
    scannedAt: graph.meta.scannedAt,
    objectCount: countObjects(graph.meta.objectCounts),
  }));

  const merged: Record<string, unknown> = {
    schemaVersion: 1,
    meta,
    nodes: sortedStrings(nodes.keys()).map((k) => nodes.get(k)),
    edges: sortedStrings(edges.keys()).map((k) => edges.get(k)),
  };
  if (colEdges.size > 0) {
    merged.columnEdges = [...colEdges.values()].sort(
      (x, y) =>
        cmp(x.toNode, y.toNode) ||
        cmp(x.toColumn, y.toColumn) ||
        cmp(x.fromNode, y.fromNode) ||
        cmp(x.fromColumn, y.fromColumn),
    );
  }
  merged.rules = [...rules].sort((x, y) => cmp(x.nodeId, y.nodeId));

  const parsed = LineageGraph.safeParse(merged);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.map(String).join('.')}: ${i.message}`)
      .join('; ');
    throw new AnalysisInputError(`the merged graph is not valid: ${detail}`);
  }
  // Return our own object, not Zod's: its key order follows the schema, ours follows the CLI (byte-identical JSON).
  return merged as LineageGraph;
}
