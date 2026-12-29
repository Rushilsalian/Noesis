import type { LineageNode } from '@noesis/shared';
import { normalisePath, type GraphIndex } from './graph';

export interface SqlHeader {
  /** `procedure`, `function`, `view`, `table` or `trigger`. */
  kind: string;
  /** Unquoted name parts, as written (`dbo.Orders` gives `['dbo', 'Orders']`). */
  parts: string[];
  /** Zero-based line of the CREATE or ALTER keyword. */
  line: number;
}

export interface DocumentNode {
  node: LineageNode;
  /** Zero-based line the object starts on. */
  line: number;
  via: 'header' | 'source';
}

const IDENT = String.raw`(?:\[(?:[^\]\r\n]|\]\])+\]|"(?:[^"\r\n]|"")+"|\`[^\`\r\n]+\`|[A-Za-z_@#$][\w@#$]*)`;
const QUALIFIED = String.raw`${IDENT}(?:\s*\.\s*${IDENT}){0,3}`;
const HEADER_RE = new RegExp(
  String.raw`\b(?:CREATE(?:\s+OR\s+(?:ALTER|REPLACE))?|ALTER)\s+(?:(?:MATERIALIZED|TEMP|TEMPORARY|UNIQUE|RECURSIVE)\s+)*(PROCEDURE|PROC|FUNCTION|VIEW|TABLE|TRIGGER)\s+(?:IF\s+NOT\s+EXISTS\s+)?(${QUALIFIED})`,
  'gi',
);
const QUALIFIED_FULL = new RegExp(`^${QUALIFIED}$`);
const IDENT_RE = new RegExp(IDENT, 'g');

/** The word-range pattern the hover uses: one qualified name on a single line. */
export const QUALIFIED_NAME_PATTERN = new RegExp(QUALIFIED);

/** Replaces comments and string literals with spaces (newlines kept) so offsets and lines stay valid. */
export function blankCommentsAndStrings(sql: string): string {
  const out: string[] = [];
  let i = 0;
  const n = sql.length;
  const blank = (s: string): string => s.replace(/[^\r\n]/g, ' ');
  while (i < n) {
    const ch = sql[i] as string;
    const next = sql[i + 1];
    if (ch === '-' && next === '-') {
      let j = i;
      while (j < n && sql[j] !== '\n') j++;
      out.push(blank(sql.slice(i, j)));
      i = j;
    } else if (ch === '/' && next === '*') {
      let depth = 1;
      let j = i + 2;
      while (j < n && depth > 0) {
        if (sql[j] === '/' && sql[j + 1] === '*') {
          depth++;
          j += 2;
        } else if (sql[j] === '*' && sql[j + 1] === '/') {
          depth--;
          j += 2;
        } else j++;
      }
      out.push(blank(sql.slice(i, j)));
      i = j;
    } else if (ch === "'") {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") j += 2;
          else break;
        } else j++;
      }
      j = Math.min(j + 1, n);
      out.push(blank(sql.slice(i, j)));
      i = j;
    } else if (ch === '[' || ch === '"') {
      // Quoted identifiers are kept: they are names.
      const close = ch === '[' ? ']' : '"';
      let j = i + 1;
      while (j < n && sql[j] !== close && sql[j] !== '\n') j++;
      j = Math.min(j + 1, n);
      out.push(sql.slice(i, j));
      i = j;
    } else {
      out.push(ch);
      i++;
    }
  }
  return out.join('');
}

/** Splits a written name such as `[dbo].[Order Items]` or `public."Orders"` into unquoted parts. Null when it is not a name. */
export function splitQualifiedName(text: string): string[] | null {
  const trimmed = text.trim();
  if (!QUALIFIED_FULL.test(trimmed)) return null;
  const parts: string[] = [];
  for (const m of trimmed.matchAll(IDENT_RE)) {
    const raw = m[0];
    if (raw.startsWith('[')) parts.push(raw.slice(1, -1).replaceAll(']]', ']'));
    else if (raw.startsWith('"')) parts.push(raw.slice(1, -1).replaceAll('""', '"'));
    else if (raw.startsWith('`')) parts.push(raw.slice(1, -1));
    else parts.push(raw);
  }
  return parts.length > 0 ? parts : null;
}

const KIND_ALIASES: Record<string, string> = { proc: 'procedure' };

/** Finds each CREATE or ALTER header (procedure, function, view, table, trigger), ignoring comments and strings. */
export function findHeaders(sql: string): SqlHeader[] {
  const clean = blankCommentsAndStrings(sql);
  const headers: SqlHeader[] = [];
  const lineStarts: number[] = [0];
  for (let i = 0; i < clean.length; i++) if (clean[i] === '\n') lineStarts.push(i + 1);
  const lineOf = (offset: number): number => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((lineStarts[mid] as number) <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  for (const m of clean.matchAll(HEADER_RE)) {
    const rawKind = (m[1] as string).toLowerCase();
    const parts = splitQualifiedName(m[2] as string);
    if (!parts) continue;
    headers.push({ kind: KIND_ALIASES[rawKind] ?? rawKind, parts, line: lineOf(m.index) });
  }
  return headers;
}

const DEFAULT_SCHEMAS: ReadonlySet<string> = new Set(['dbo', 'public']);

/**
 * Resolves a written name to a node id. A qualified name must match the id's tail; an unqualified name
 * matches when it is unique, or unique among the default schemas (dbo, public). `preferType` breaks ties.
 */
export function resolveName(index: GraphIndex, parts: readonly string[], preferType?: string): LineageNode | undefined {
  if (parts.length === 0) return undefined;
  const key = parts
    .slice(-3)
    .map((p) => p.toLowerCase())
    .join('.');
  const ids = index.bySuffix.get(key);
  if (!ids || ids.length === 0) return undefined;
  let candidates = ids.map((id) => index.byId.get(id)).filter((n): n is LineageNode => n !== undefined);
  if (candidates.length > 1 && preferType) {
    const typed = candidates.filter((n) => n.type === preferType);
    if (typed.length > 0) candidates = typed;
  }
  if (candidates.length > 1) {
    const defaults = candidates.filter((n) => DEFAULT_SCHEMAS.has(n.schema.toLowerCase()));
    if (defaults.length === 1) return defaults[0];
    return undefined;
  }
  return candidates[0];
}

function sameFile(sourceFile: string, candidate: string): boolean {
  if (sourceFile === candidate) return true;
  return candidate.endsWith(`/${sourceFile}`) || sourceFile.endsWith(`/${candidate}`);
}

/** Nodes whose `source.file` is the given file. `candidates` are alternate spellings: workspace-relative and absolute. */
export function nodesBySource(index: GraphIndex, candidates: readonly string[]): LineageNode[] {
  const wanted = candidates.map(normalisePath).filter((c) => c.length > 0);
  const found = new Map<string, LineageNode>();
  for (const [file, nodes] of index.bySourceFile) {
    if (wanted.some((w) => sameFile(file, w))) for (const node of nodes) found.set(node.id, node);
  }
  return [...found.values()];
}

/**
 * Maps a .sql document to graph nodes: by its CREATE/ALTER headers first, then by the node's
 * source file and line for objects the headers did not name. Sorted by line.
 */
export function matchDocument(index: GraphIndex, doc: { text: string; pathCandidates: readonly string[] }): DocumentNode[] {
  const entries: DocumentNode[] = [];
  const seen = new Set<string>();
  const bySource = nodesBySource(index, doc.pathCandidates);
  for (const header of findHeaders(doc.text)) {
    const node = resolveName(index, header.parts, header.kind);
    // A PostgreSQL trigger's node is named `table.trigger`; its file and line find it below.
    if (header.kind === 'trigger' && node?.type !== 'trigger') continue;
    if (node && !seen.has(node.id)) {
      seen.add(node.id);
      entries.push({ node, line: header.line, via: 'header' });
    }
  }
  for (const node of bySource) {
    if (seen.has(node.id) || !node.source) continue;
    seen.add(node.id);
    entries.push({ node, line: Math.max(0, node.source.line - 1), via: 'source' });
  }
  return entries.sort((a, b) => a.line - b.line);
}

/** The object the cursor is inside: the last one starting at or above the line, else the first. */
export function nodeAtLine(entries: readonly DocumentNode[], line: number): DocumentNode | undefined {
  let best: DocumentNode | undefined;
  for (const entry of entries) {
    if (entry.line <= line) best = entry;
  }
  return best ?? entries[0];
}
