import { NODE_ID_REGEX } from '@noesis/shared';

/** Invalid input (bad alias, merge that cannot be represented). The CLI exits 2 for the same cases. */
export class AnalysisInputError extends Error {
  override readonly name = 'AnalysisInputError';
}

export const MODULE_TYPES: ReadonlySet<string> = new Set(['view', 'procedure', 'function', 'trigger']);

/** Compares by Unicode code point, like Python's `sorted` on str (the default JS sort uses UTF-16 units). */
export function cmp(a: string, b: string): number {
  if (a === b) return 0;
  const ia = a[Symbol.iterator]();
  const ib = b[Symbol.iterator]();
  for (;;) {
    const x = ia.next();
    const y = ib.next();
    if (x.done === true && y.done === true) return 0;
    if (x.done === true) return -1;
    if (y.done === true) return 1;
    const cx = x.value.codePointAt(0) ?? 0;
    const cy = y.value.codePointAt(0) ?? 0;
    if (cx !== cy) return cx < cy ? -1 : 1;
  }
}

export function sortedStrings(values: Iterable<string>): string[] {
  return [...values].sort(cmp);
}

/** Lower-case sha256 hex of the UTF-8 text, via Web Crypto. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Same text as the CLI's `to_json`: two-space indent, insertion-ordered keys, trailing newline. */
export function toJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  const rb = b as Record<string, unknown>;
  const ra = a as Record<string, unknown>;
  return ka.every((k) => Object.hasOwn(rb, k) && deepEqual(ra[k], rb[k]));
}

/** Lower-cased bracket-quoted parts joined by '.', ']' escaped as ']]'. */
export function nodeIdOf(...parts: string[]): string {
  return parts.map((p) => `[${p.toLowerCase().replaceAll(']', ']]')}]`).join('.');
}

export function isValidNodeId(value: string): boolean {
  return NODE_ID_REGEX.test(value);
}

/** Splits `[a].[b]` or `a.b.c` into its parts (brackets may hold dots and `]]`). */
export function splitObjectName(text: string): string[] {
  const parts: string[] = [];
  let buf = '';
  let inBracket = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (inBracket) {
      if (ch === ']') {
        if (text.charAt(i + 1) === ']') {
          buf += ']';
          i += 1;
        } else {
          inBracket = false;
        }
      } else {
        buf += ch;
      }
    } else if (ch === '[') {
      inBracket = true;
    } else if (ch === '.') {
      parts.push(buf);
      buf = '';
    } else {
      buf += ch;
    }
  }
  parts.push(buf);
  return parts;
}

export function graphDialect(graph: { meta: { dialect?: string | undefined } }): string {
  return graph.meta.dialect ?? 'tsql';
}
