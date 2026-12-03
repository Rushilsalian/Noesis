/** Small RFC 4180 CSV reader/writer (quotes, escaped quotes, CRLF). No dependencies. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i] as string;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

/** Parse with a required header; returns objects keyed by header name. */
export function parseCsvObjects<const H extends readonly string[]>(text: string, requiredHeader: H): Record<H[number], string>[] {
  const [head, ...rest] = parseCsv(text);
  if (!head) throw new Error('csv_empty');
  const header = head.map((h) => h.trim());
  if (header.length !== requiredHeader.length || header.some((h, i) => h !== requiredHeader[i])) {
    throw new Error('csv_bad_header');
  }
  return rest.map((cells) => {
    if (cells.length !== header.length) throw new Error('csv_bad_row');
    const o: Record<string, string> = {};
    header.forEach((h, i) => {
      o[h] = (cells[i] as string).trim();
    });
    return o as Record<H[number], string>;
  });
}

export function csvEscape(v: string | number): string {
  const s = String(v);
  const safe = /^[=+@\t\r-]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return `${rows.map((r) => r.map(csvEscape).join(',')).join('\n')}\n`;
}
