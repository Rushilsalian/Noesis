/** Block parser for the Markdown subset used by trusted local content files. */

export type MarkdownBlock =
  | { type: 'heading'; level: 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'code'; lang: string; code: string }
  | { type: 'list'; ordered: boolean; items: ListItem[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'quote'; blocks: MarkdownBlock[] };

export interface ListItem {
  /** True for `- [ ]` checklist items. */
  task: boolean;
  blocks: MarkdownBlock[];
}

const FENCE = /^```(\S*)\s*$/;
const HEADING = /^(#{2,3})\s+(.+)$/;
const LIST_ITEM = /^(-|\d+\.)(\s+)(.*)$/;
const TABLE_RULE = /^\|(\s*:?-+:?\s*\|)+\s*$/;

function startsBlock(line: string): boolean {
  return FENCE.test(line) || HEADING.test(line) || LIST_ITEM.test(line) || line.startsWith('>') || line.startsWith('|');
}

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  return parseLines(source.split(/\r?\n/));
}

function parseLines(lines: readonly string[]): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  const at = (n: number): string => lines[n] ?? '';

  while (i < lines.length) {
    const line = at(i);
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && at(i).trimEnd() !== '```') {
        code.push(at(i));
        i += 1;
      }
      if (i >= lines.length) throw new Error('Unclosed code fence in Markdown content');
      i += 1;
      blocks.push({ type: 'code', lang: fence[1] ?? '', code: code.join('\n') });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1] === '##' ? 2 : 3, text: (heading[2] ?? '').trim() });
      i += 1;
      continue;
    }

    if (line.startsWith('|') && TABLE_RULE.test(at(i + 1))) {
      const head = tableCells(line);
      const rows: string[][] = [];
      i += 2;
      while (at(i).startsWith('|')) {
        rows.push(tableCells(at(i)));
        i += 1;
      }
      blocks.push({ type: 'table', head, rows });
      continue;
    }

    if (line.startsWith('>')) {
      const inner: string[] = [];
      while (at(i).startsWith('>')) {
        inner.push(at(i).replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'quote', blocks: parseLines(inner) });
      continue;
    }

    const first = LIST_ITEM.exec(line);
    if (first) {
      const ordered = first[1] !== '-';
      const items: ListItem[] = [];
      while (i < lines.length) {
        const match = LIST_ITEM.exec(at(i));
        if (!match || (match[1] !== '-') !== ordered) break;
        const width = (match[1] ?? '').length + (match[2] ?? '').length;
        const raw = match[3] ?? '';
        const task = /^\[[ x]\]\s+/.test(raw);
        const itemLines = [raw.replace(/^\[[ x]\]\s+/, '')];
        i += 1;
        while (i < lines.length) {
          const next = at(i);
          const blank = !next.trim();
          if (blank && !(at(i + 1).trim() && indentOf(at(i + 1)) >= 2)) break;
          if (!blank && indentOf(next) < 2) break;
          itemLines.push(blank ? '' : next.slice(Math.min(indentOf(next), width)));
          i += 1;
        }
        items.push({ task, blocks: parseLines(itemLines) });
        // A single blank line between two items keeps them in the same list.
        if (!at(i).trim() && LIST_ITEM.test(at(i + 1))) i += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    const text = [line.trim()];
    i += 1;
    while (i < lines.length && at(i).trim() && !startsBlock(at(i))) {
      text.push(at(i).trim());
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: text.join(' ') });
  }
  return blocks;
}

/** Heading text to a stable element id. */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Whole minutes to read `source`, at 200 words a minute. */
export function readingMinutes(source: string): number {
  return Math.max(1, Math.round(source.split(/\s+/).filter(Boolean).length / 200));
}
