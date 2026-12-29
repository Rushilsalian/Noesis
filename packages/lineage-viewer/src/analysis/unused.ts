import type {
  LineageEdge,
  LineageGraph,
  LineageNode,
  LineageUnusedCategory,
  LineageUnusedItem,
  LineageUnusedReport,
} from '@noesis/shared';
import { cmp, isValidNodeId, MODULE_TYPES, nodeIdOf, splitObjectName } from './common';

/**
 * Port of `noesis_lineage/unused.py`. Everything is derived from the graph only: a hit means "not referenced by
 * database code; apps may still use it". Edges follow data flow: `reads` runs source -> reader, `writes` runs
 * writer -> target, `calls`/`references`/`fk` run dependant -> target. Self edges are ignored. `fires` (table ->
 * trigger) and a trigger reading its own table are not uses, but they lower the confidence.
 */

export const UNUSED_NOTICE = 'not referenced by database code; apps may still use it';
export const UNUSED_CATEGORIES = [
  'table_unread',
  'table_write_only',
  'view_unread',
  'procedure_uncalled',
  'function_uncalled',
  'broken_reference',
] as const satisfies readonly LineageUnusedCategory[];

const UNRESOLVED_RE = /^Object '(.+)' was not found in the catalog$/;
const LOW_NOTE = ' Some module builds SQL at run time, so reads and calls may be missed.';

/** `*` matches any run of characters and `?` one character; everything else is literal. Case-insensitive. */
export function compileGlob(pattern: string): RegExp {
  let body = '';
  for (const ch of pattern) {
    if (ch === '*') body += '.*';
    else if (ch === '?') body += '.';
    else body += /[\\^$.*+?()[\]{}|/]/.test(ch) ? `\\${ch}` : ch;
  }
  return new RegExp(`^(?:${body})$`, 'isu');
}

/** Parses ignore-file text: one pattern per line, blank lines and `#` comments skipped. */
export function parseIgnoreText(text: string): RegExp[] {
  const out: RegExp[] = [];
  const lineBreak = new RegExp(['\\r\\n', '[\\n\\r\\v\\f\\x85\\u2028\\u2029]'].join('|'));
  for (const raw of text.replace(new RegExp('^\\uFEFF'), '').split(lineBreak)) {
    const line = raw.trim();
    if (line !== '' && !line.startsWith('#')) out.push(compileGlob(line));
  }
  return out;
}

export interface UnusedOptions {
  excludeSchemas?: readonly string[];
  ignore?: readonly RegExp[];
}

function missingId(message: string, defaultSchema: string): string | null {
  const match = UNRESOLVED_RE.exec(message);
  if (match === null) return null;
  let parts = (match[1] as string).split('.');
  if (parts.length > 4 || parts.some((p) => p === '')) return null;
  if (parts.length === 1) parts = [defaultSchema, parts[0] as string];
  const nid = nodeIdOf(...parts);
  return isValidNodeId(nid) ? nid : null;
}

/** An unresolved stub that points into a database this graph already covers. */
function stubInScannedDatabase(stubId: string, graph: LineageGraph): boolean {
  const { meta } = graph;
  const parts = splitObjectName(stubId).map((p) => p.toLowerCase());
  if (meta.inputKind === 'merge') {
    const aliases = new Set((meta.sources ?? []).map((s) => s.alias.toLowerCase()));
    return parts.length >= 3 && aliases.has(parts.slice(0, -2).join('.'));
  }
  return meta.databaseName !== undefined && parts.length === 3 && parts[0] === meta.databaseName.toLowerCase();
}

export function findUnused(graph: LineageGraph, options: UnusedOptions = {}): LineageUnusedReport {
  const nodes = new Map<string, LineageNode>(graph.nodes.map((n) => [n.id, n]));
  const excluded = new Set((options.excludeSchemas ?? []).map((s) => s.toLowerCase()));
  const patterns = options.ignore ?? [];

  const readsOut = new Set<string>();
  const writesIn = new Set<string>();
  const usedIn = new Set<string>(); // calls/references in, fk in
  const firesKey = (e: LineageEdge): string => `${e.from}->${e.to}`;
  const fires = new Set<string>();
  const triggersOn = new Map<string, number>();
  for (const e of graph.edges) {
    if (e.kind !== 'fires' || fires.has(firesKey(e))) continue;
    fires.add(firesKey(e));
    if (nodes.get(e.to)?.trigger?.enabled !== false) triggersOn.set(e.from, (triggersOn.get(e.from) ?? 0) + 1);
  }
  for (const e of graph.edges as readonly LineageEdge[]) {
    if (e.from === e.to) continue;
    if (e.kind === 'fires' || (e.kind === 'reads' && fires.has(firesKey(e)))) continue;
    if (e.kind === 'reads') readsOut.add(e.from);
    else if (e.kind === 'writes') writesIn.add(e.to);
    else usedIn.add(e.to);
  }

  const dynamic = graph.nodes.some((n) => (n.parseIssues ?? []).some((i) => i.code === 'dynamic_sql'));

  const skip = (nid: string): boolean => {
    const node = nodes.get(nid) as LineageNode;
    if (excluded.has(node.schema.toLowerCase())) return true;
    const dotted = `${node.schema}.${node.name}`;
    return patterns.some((p) => p.test(nid) || p.test(dotted));
  };

  const items: LineageUnusedItem[] = [];
  const add = (id: string, category: LineageUnusedCategory, reason: string, missing?: string): void => {
    const fired = missing === undefined ? (triggersOn.get(id) ?? 0) : 0;
    const confidence = dynamic || fired > 0 ? 'low' : 'high';
    const full = reason + (fired > 0 ? `; writing to it runs ${fired} trigger(s)` : '') + (dynamic ? LOW_NOTE : '');
    items.push(
      missing !== undefined
        ? { id, category, missing, confidence, reason: full }
        : { id, category, confidence, reason: full },
    );
  };

  for (const [nid, n] of nodes) {
    if (!(n.type === 'table' || n.type === 'view' || n.type === 'procedure' || n.type === 'function') || skip(nid)) {
      continue;
    }
    const used = usedIn.has(nid);
    if (n.type === 'table' && !used && !readsOut.has(nid)) {
      if (writesIn.has(nid)) add(nid, 'table_write_only', `Written but never read; ${UNUSED_NOTICE}`);
      else add(nid, 'table_unread', `Never read or written; ${UNUSED_NOTICE}`);
    } else if (n.type === 'view' && !(used || readsOut.has(nid) || writesIn.has(nid))) {
      add(nid, 'view_unread', `Never read; ${UNUSED_NOTICE}`);
    } else if (n.type === 'procedure' && !used) {
      add(nid, 'procedure_uncalled', `Never called; ${UNUSED_NOTICE}`);
    } else if (n.type === 'function' && !(used || readsOut.has(nid))) {
      add(nid, 'function_uncalled', `Never called; ${UNUSED_NOTICE}`);
    }
  }

  const defaultSchema = graph.meta.dialect === 'postgres' ? 'public' : 'dbo';
  const broken = new Map<string, { module: string; missing: string; reason: string }>();
  const record = (module: string, missing: string, reason: string): void => {
    broken.set(JSON.stringify([module, missing]), { module, missing, reason });
  };
  for (const [nid, n] of nodes) {
    if (!MODULE_TYPES.has(n.type) || skip(nid)) continue;
    for (const issue of n.parseIssues ?? []) {
      if (issue.code !== 'unresolved_reference') continue;
      const missing = missingId(issue.message, defaultSchema);
      if (missing !== null && !nodes.has(missing)) {
        record(nid, missing, `References ${missing}, which is not in the scanned database`);
      }
    }
  }
  for (const e of graph.edges) {
    for (const [module, other] of [
      [e.from, e.to],
      [e.to, e.from],
    ] as const) {
      const moduleNode = nodes.get(module);
      if (
        moduleNode !== undefined &&
        MODULE_TYPES.has(moduleNode.type) &&
        nodes.get(other)?.type === 'external' &&
        !skip(module) &&
        stubInScannedDatabase(other, graph)
      ) {
        record(module, other, `References ${other}, which is in a scanned database but was not found there`);
      }
    }
  }
  for (const { module, missing, reason } of broken.values()) add(module, 'broken_reference', reason, missing);

  const rank = new Map<string, number>(UNUSED_CATEGORIES.map((c, i) => [c, i]));
  items.sort(
    (x, y) =>
      (rank.get(x.category) as number) - (rank.get(y.category) as number) ||
      cmp(x.id, y.id) ||
      cmp(x.missing ?? '', y.missing ?? ''),
  );
  const count = (c: LineageUnusedCategory): number => items.filter((i) => i.category === c).length;
  return {
    reportVersion: 1,
    items,
    summary: {
      total: items.length,
      byCategory: {
        table_unread: count('table_unread'),
        table_write_only: count('table_write_only'),
        view_unread: count('view_unread'),
        procedure_uncalled: count('procedure_uncalled'),
        function_uncalled: count('function_uncalled'),
        broken_reference: count('broken_reference'),
      },
      high: items.filter((i) => i.confidence === 'high').length,
      low: items.filter((i) => i.confidence === 'low').length,
    },
  };
}

/** RFC 4180 CSV of the report: id, category, missing, confidence, reason. */
export function unusedToCsv(items: readonly LineageUnusedItem[]): string {
  const cell = (v: string): string => {
    // Spreadsheet formula guard on top of RFC 4180 quoting.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const rows = [['id', 'category', 'missing', 'confidence', 'reason']];
  for (const i of items) rows.push([i.id, i.category, i.missing ?? '', i.confidence, i.reason]);
  return `${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
