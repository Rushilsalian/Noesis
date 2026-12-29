import type {
  LineageDiff,
  LineageDiffChangedEdge,
  LineageDiffChangedNode,
  LineageDiffColumnEdgeKey,
  LineageDiffFinding,
  LineageDiffNodeField,
  LineageDiffRuleKey,
  LineageEdge,
  LineageGraph,
  LineageNode,
} from '@noesis/shared';
import { LINEAGE_DIFF_MAX_DEPENDENTS } from '@noesis/shared';
import { cmp, deepEqual, graphDialect, sha256Hex, sortedStrings } from './common';

/**
 * Port of `noesis_lineage/diff.py`. Identity keys: node `id`; edge `id`; column edge
 * `fromNode|fromColumn|toNode|toColumn`; rule `nodeId|kind|sha256(sql)[:16]`.
 */

export const FAIL_ON_MODES = ['removed', 'removed-dependents', 'parse-regressions', 'any'] as const;
export type FailOnMode = (typeof FAIL_ON_MODES)[number];

const STATUS_RANK: ReadonlyMap<string, number> = new Map([
  ['ok', 0],
  ['partial', 1],
  ['failed', 2],
]);
const CODE_REMOVED = 'removed_with_dependents';
const CODE_PARSE = 'new_parse_failure';
const CODE_UNRESOLVED = 'new_unresolved_reference';

type ColumnKey = readonly [string, string, string, string];
type RuleKey = readonly [string, string, string];

function colKeyText(k: ColumnKey): string {
  return JSON.stringify(k);
}

function cmpTuple(a: readonly string[], b: readonly string[]): number {
  for (let i = 0; i < a.length; i++) {
    const c = cmp(a[i] ?? '', b[i] ?? '');
    if (c !== 0) return c;
  }
  return 0;
}

function side(graph: LineageGraph): LineageDiff['a'] {
  const { databaseHash, scannedAt, toolVersion } = graph.meta;
  return { databaseHash, scannedAt, toolVersion };
}

type NormColumn = readonly [string, string, boolean];

function columnsNorm(node: LineageNode): NormColumn[] {
  return (node.columns ?? [])
    .map((c): NormColumn => [c.name, c.dataType, c.nullable])
    .sort((x, y) => {
      return (
        cmp(x[0].toLowerCase(), y[0].toLowerCase()) ||
        cmp(x[0], y[0]) ||
        cmp(x[1], y[1]) ||
        Number(x[2]) - Number(y[2])
      );
    });
}

/**
 * Which of type, parseStatus, columns, sql, parameters, trigger differ between two nodes. `columns` ignores order;
 * `sql` counts only when both sides carry it; `parameters` keep their order.
 */
export function changedFields(a: LineageNode, b: LineageNode): LineageDiffNodeField[] {
  const out: LineageDiffNodeField[] = [];
  if (a.type !== b.type) out.push('type');
  if (a.parseStatus !== b.parseStatus) out.push('parseStatus');
  if (!deepEqual(columnsNorm(a), columnsNorm(b))) out.push('columns');
  if (a.sql !== undefined && b.sql !== undefined && a.sql !== b.sql) out.push('sql');
  if (!deepEqual(a.parameters ?? [], b.parameters ?? [])) out.push('parameters');
  if (!deepEqual(a.trigger, b.trigger)) out.push('trigger');
  // Scans older than 0.4.0 carry no keys, so a key counts only when both sides have one.
  if (a.primaryKey && b.primaryKey && !deepEqual(a.primaryKey, b.primaryKey)) out.push('primaryKey');
  return out;
}

/** Only when both sides carry the keys; referenced columns likewise. */
function foreignKeysDiffer(a: LineageEdge, b: LineageEdge): boolean {
  if (!a.foreignKeys?.length || !b.foreignKeys?.length) return false;
  const withRef = [...a.foreignKeys, ...b.foreignKeys].every((fk) => fk.refColumns !== undefined);
  const norm = (e: LineageEdge) =>
    (e.foreignKeys ?? []).map((fk) => [fk.name ?? null, fk.columns, withRef ? (fk.refColumns ?? null) : null]);
  return !deepEqual(norm(a), norm(b));
}

function edgeFields(a: LineageEdge, b: LineageEdge): string[] {
  const out: string[] = [];
  if (!deepEqual(sortedStrings(a.columns ?? []), sortedStrings(b.columns ?? []))) out.push('columns');
  if (a.source !== b.source) out.push('source');
  if (foreignKeysDiffer(a, b)) out.push('foreignKeys');
  return out;
}

function colKey(ce: { fromNode: string; fromColumn: string; toNode: string; toColumn: string }): ColumnKey {
  return [ce.fromNode, ce.fromColumn, ce.toNode, ce.toColumn];
}

/** The node that depends on `target` through `edge`, if the edge expresses a dependency. */
function dependentOfEdge(edge: LineageEdge, target: string): string | null {
  if (edge.kind === 'reads' || edge.kind === 'fires') return edge.from === target ? edge.to : null;
  return edge.to === target ? edge.from : null;
}

function referencers(graph: LineageGraph, target: string, column: string | null): Set<string> {
  const out = new Set<string>();
  const needle = column !== null ? column.toLowerCase() : null;
  for (const e of graph.edges) {
    const dep = dependentOfEdge(e, target);
    if (dep === null) continue;
    if (needle !== null && !(e.columns ?? []).some((c) => c.toLowerCase() === needle)) continue;
    out.add(dep);
  }
  if (needle !== null) {
    for (const ce of graph.columnEdges ?? []) {
      if (ce.fromNode === target && ce.fromColumn.toLowerCase() === needle) out.add(ce.toNode);
    }
  }
  out.delete(target);
  return out;
}

/** Survivors that still reference a removed object or column (B still does, or A did and the SQL did not change). */
function dependentsOf(
  a: LineageGraph,
  b: LineageGraph,
  changedSql: ReadonlySet<string>,
  bIds: ReadonlySet<string>,
  target: string,
  column: string | null,
): Set<string> {
  const found = referencers(b, target, column);
  for (const n of referencers(a, target, column)) if (!changedSql.has(n)) found.add(n);
  return new Set([...found].filter((n) => bIds.has(n)));
}

function finding(
  code: LineageDiffFinding['code'],
  id: string,
  dependents: Iterable<string>,
  column?: string,
): LineageDiffFinding {
  const sorted = sortedStrings(dependents).slice(0, LINEAGE_DIFF_MAX_DEPENDENTS);
  return column !== undefined ? { code, id, column, dependents: sorted } : { code, id, dependents: sorted };
}

async function ruleKeys(graph: LineageGraph): Promise<Map<string, RuleKey>> {
  const out = new Map<string, RuleKey>();
  for (const r of graph.rules) {
    const key: RuleKey = [r.nodeId, r.kind, (await sha256Hex(r.sql)).slice(0, 16)];
    out.set(JSON.stringify(key), key);
  }
  return out;
}

function setMinus<T>(a: ReadonlyMap<string, T>, b: ReadonlyMap<string, T>): T[] {
  return [...a].filter(([k]) => !b.has(k)).map(([, v]) => v);
}

/** Nodes defined in A that are only inferred (their definition was deleted) in B. */
export function droppedDefinitions(a: LineageGraph, b: LineageGraph): string[] {
  const bOrigin = new Map(b.nodes.map((n) => [n.id, n.origin]));
  return sortedStrings(
    a.nodes.filter((n) => bOrigin.get(n.id) === 'inferred' && n.origin !== 'inferred').map((n) => n.id),
  );
}

/** Compares two validated graphs. Output is byte-identical to `noesis-lineage diff --json`. */
export async function diffGraphs(a: LineageGraph, b: LineageGraph): Promise<LineageDiff> {
  const aNodes = new Map(a.nodes.map((n) => [n.id, n]));
  const bNodes = new Map(b.nodes.map((n) => [n.id, n]));
  const aIds = new Set(aNodes.keys());
  const bIds = new Set(bNodes.keys());

  const added = sortedStrings([...bIds].filter((i) => !aIds.has(i)));
  const removed = sortedStrings([...aIds].filter((i) => !bIds.has(i)));
  const changed: LineageDiffChangedNode[] = [];
  const changedSql = new Set<string>();
  const shared = sortedStrings([...aIds].filter((i) => bIds.has(i)));
  for (const id of shared) {
    const fields = changedFields(aNodes.get(id) as LineageNode, bNodes.get(id) as LineageNode);
    if (fields.length > 0) changed.push({ id, fields });
    if (fields.includes('sql')) changedSql.add(id);
  }

  const aEdges = new Map(a.edges.map((e) => [e.id, e]));
  const bEdges = new Map(b.edges.map((e) => [e.id, e]));
  const edgesAdded = sortedStrings([...bEdges.keys()].filter((i) => !aEdges.has(i)));
  const edgesRemoved = sortedStrings([...aEdges.keys()].filter((i) => !bEdges.has(i)));
  const edgesChanged: LineageDiffChangedEdge[] = [];
  for (const id of sortedStrings([...aEdges.keys()].filter((i) => bEdges.has(i)))) {
    const fields = edgeFields(aEdges.get(id) as LineageEdge, bEdges.get(id) as LineageEdge);
    if (fields.length > 0) edgesChanged.push({ id, fields });
  }

  const aCols = new Map((a.columnEdges ?? []).map((ce) => [colKeyText(colKey(ce)), colKey(ce)]));
  const bCols = new Map((b.columnEdges ?? []).map((ce) => [colKeyText(colKey(ce)), colKey(ce)]));
  const colsAdded = setMinus(bCols, aCols).sort(cmpTuple);
  const colsRemoved = setMinus(aCols, bCols).sort(cmpTuple);
  const aRules = await ruleKeys(a);
  const bRules = await ruleKeys(b);
  const rulesAdded = setMinus(bRules, aRules).sort(cmpTuple);
  const rulesRemoved = setMinus(aRules, bRules).sort(cmpTuple);

  const findings: LineageDiffFinding[] = [];

  // removed_with_dependents: removed objects, then removed columns of surviving nodes.
  for (const id of removed) {
    if ((aNodes.get(id) as LineageNode).type === 'external') continue;
    const deps = dependentsOf(a, b, changedSql, bIds, id, null);
    if (deps.size > 0) findings.push(finding(CODE_REMOVED, id, deps));
  }
  for (const id of droppedDefinitions(a, b)) {
    const deps = dependentsOf(a, b, changedSql, bIds, id, null);
    if (deps.size > 0) findings.push(finding(CODE_REMOVED, id, deps));
  }
  for (const id of shared) {
    const aNode = aNodes.get(id) as LineageNode;
    const bNode = bNodes.get(id) as LineageNode;
    const aNamed = new Map((aNode.columns ?? []).map((c) => [c.name.toLowerCase(), c.name]));
    const bNames = new Set((bNode.columns ?? []).map((c) => c.name.toLowerCase()));
    if (aNamed.size === 0 || (bNode.columns ?? []).length === 0) continue;
    for (const lowered of sortedStrings([...aNamed.keys()].filter((k) => !bNames.has(k)))) {
      const name = aNamed.get(lowered) as string;
      const deps = dependentsOf(a, b, changedSql, bIds, id, name);
      if (deps.size > 0) findings.push(finding(CODE_REMOVED, id, deps, name));
    }
  }

  // new_parse_failure: failed in B, not failed in A (new nodes included).
  for (const id of sortedStrings(bIds)) {
    if ((bNodes.get(id) as LineageNode).parseStatus !== 'failed') continue;
    if (aNodes.get(id)?.parseStatus === 'failed') continue;
    findings.push(finding(CODE_PARSE, id, []));
  }

  // new_unresolved_reference: an external stub that appears in B only.
  for (const id of added) {
    if ((bNodes.get(id) as LineageNode).type !== 'external') continue;
    const users = new Set<string>();
    for (const e of b.edges) {
      if (e.from === id && e.to !== id) users.add(e.to);
      else if (e.to === id && e.from !== id) users.add(e.from);
    }
    findings.push(finding(CODE_UNRESOLVED, id, users));
  }

  findings.sort((x, y) => cmp(x.code, y.code) || cmp(x.id, y.id) || cmp(x.column ?? '', y.column ?? ''));

  const colText = (k: ColumnKey): LineageDiffColumnEdgeKey => ({
    fromNode: k[0],
    fromColumn: k[1],
    toNode: k[2],
    toColumn: k[3],
  });
  const ruleText = (k: RuleKey): LineageDiffRuleKey => ({
    nodeId: k[0],
    kind: k[1] as LineageDiffRuleKey['kind'],
    sqlHash: k[2],
  });

  return {
    diffVersion: 1,
    a: side(a),
    b: side(b),
    summary: {
      nodesAdded: added.length,
      nodesRemoved: removed.length,
      nodesChanged: changed.length,
      edgesAdded: edgesAdded.length,
      edgesRemoved: edgesRemoved.length,
      edgesChanged: edgesChanged.length,
      columnEdgesAdded: colsAdded.length,
      columnEdgesRemoved: colsRemoved.length,
      rulesAdded: rulesAdded.length,
      rulesRemoved: rulesRemoved.length,
      findings: findings.length,
    },
    nodes: { added, removed, changed },
    edges: { added: edgesAdded, removed: edgesRemoved, changed: edgesChanged },
    columnEdges: { added: colsAdded.map(colText), removed: colsRemoved.map(colText) },
    rules: { added: rulesAdded.map(ruleText), removed: rulesRemoved.map(ruleText) },
    findings,
  };
}

export function dialectWarning(a: LineageGraph, b: LineageGraph): string | null {
  const da = graphDialect(a);
  const db = graphDialect(b);
  if (da === db) return null;
  return `warning: the graphs use different dialects (${da} vs ${db}); comparing anyway`;
}

/** The `--fail-on` modes (in the order given, de-duplicated) that the diff trips. */
export function matchedConditions(
  result: LineageDiff,
  a: LineageGraph,
  b: LineageGraph,
  modes: readonly FailOnMode[],
): FailOnMode[] {
  const { summary } = result;
  const codes = new Set(result.findings.map((f) => f.code));
  const aStatus = new Map(a.nodes.map((n) => [n.id, n.parseStatus]));
  const bStatus = new Map(b.nodes.map((n) => [n.id, n.parseStatus]));
  const rank = (s: string | undefined): number => (s === undefined ? -1 : (STATUS_RANK.get(s) ?? -1));
  const worse = result.nodes.changed.some(
    (c) => c.fields.includes('parseStatus') && rank(bStatus.get(c.id)) > rank(aStatus.get(c.id)),
  );
  const checks: Record<FailOnMode, boolean> = {
    removed: summary.nodesRemoved > 0 || droppedDefinitions(a, b).length > 0,
    'removed-dependents': codes.has(CODE_REMOVED),
    'parse-regressions': codes.has(CODE_PARSE) || worse,
    any: Object.entries(summary).some(([k, v]) => k !== 'findings' && v > 0),
  };
  const seen: FailOnMode[] = [];
  for (const mode of modes) if (!seen.includes(mode) && checks[mode]) seen.push(mode);
  return seen;
}

/** The CLI's exit code for a diff: 1 when any requested `--fail-on` mode matched, otherwise 0. */
export function failOnExitCode(
  result: LineageDiff,
  a: LineageGraph,
  b: LineageGraph,
  modes: readonly FailOnMode[],
): 0 | 1 {
  return matchedConditions(result, a, b, modes).length > 0 ? 1 : 0;
}
