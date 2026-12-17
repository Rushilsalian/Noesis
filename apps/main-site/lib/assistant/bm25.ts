/**
 * BM25 retrieval over index chunks (spec §4 fallback). No dependency.
 * Query and documents share one normaliser: lowercase, synonym map, alphanumeric tokens,
 * stopwords removed, trailing plural "s" stripped.
 */
import type { IndexChunk } from './schemas';
import { BM25_B, BM25_K1 } from './config';

const STOPWORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for', 'from', 'how', 'i', 'in',
  'is', 'it', 'its', 'me', 'my', 'of', 'on', 'or', 'so', 'that', 'the', 'this', 'to', 'we', 'what', 'when',
  'where', 'which', 'who', 'will', 'with', 'you', 'your', 'about', 'there', 'tell', 'please',
]);

/** Phrase-level synonyms, applied to documents and queries alike. */
const SYNONYMS: readonly (readonly [RegExp, string])[] = [
  [/\b(?:mssql|ms sql|t-sql|tsql|sqlserver|sql-server)\b/g, ' sql server '],
  [/\b(?:pg|postgres|pgsql)\b/g, ' postgresql '],
  [/\bdashboards?\b/g, ' dashboard embed '],
  [/\blicen[cs]es?\b/g, ' license '],
];

/** Lowercases, applies synonyms and returns searchable tokens. */
export function tokenize(text: string): string[] {
  let s = text.toLowerCase();
  for (const [re, to] of SYNONYMS) s = s.replace(re, to);
  const out: string[] = [];
  for (const raw of s.split(/[^a-z0-9]+/)) {
    if (!raw || STOPWORDS.has(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

function stem(t: string): string {
  // upload / uploaded / uploading, scan / scanned / scanning
  if (t.length > 5 && (t.endsWith('ing') || t.endsWith('ed'))) {
    const base = t.endsWith('ing') ? t.slice(0, -3) : t.slice(0, -2);
    return /([^aeiou])\1$/.test(base) ? base.slice(0, -1) : base;
  }
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us')) return t.slice(0, -1);
  return t;
}

export interface Bm25Index {
  readonly chunks: readonly IndexChunk[];
  readonly tf: readonly ReadonlyMap<string, number>[];
  readonly lengths: readonly number[];
  readonly avgLength: number;
  readonly idf: ReadonlyMap<string, number>;
}

export function buildBm25(chunks: readonly IndexChunk[]): Bm25Index {
  const tf: Map<string, number>[] = [];
  const lengths: number[] = [];
  const df = new Map<string, number>();
  for (const chunk of chunks) {
    // The title is part of what a visitor would search for.
    const tokens = tokenize(`${chunk.title} ${chunk.text}`);
    const counts = new Map<string, number>();
    for (const t of tokens) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const t of counts.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    tf.push(counts);
    lengths.push(tokens.length);
  }
  const n = chunks.length;
  const idf = new Map<string, number>();
  for (const [t, d] of df) idf.set(t, Math.log(1 + (n - d + 0.5) / (d + 0.5)));
  const avgLength = n === 0 ? 0 : lengths.reduce((a, b) => a + b, 0) / n;
  return { chunks, tf, lengths, avgLength, idf };
}

export interface Bm25Hit {
  chunk: IndexChunk;
  score: number;
  /** Share of the distinct query terms that occur in the chunk (0..1). */
  coverage: number;
}

/** Scored chunks with query-term coverage, best first. Chunks with score 0 are never returned. */
export function searchBm25Detailed(index: Bm25Index, query: string, k: number): Bm25Hit[] {
  const terms = [...new Set(tokenize(query))];
  if (terms.length === 0 || index.chunks.length === 0) return [];
  const scored: (Bm25Hit & { i: number })[] = [];
  for (let i = 0; i < index.chunks.length; i++) {
    const counts = index.tf[i];
    const chunk = index.chunks[i];
    if (!counts || !chunk) continue;
    const len = index.lengths[i] ?? 0;
    const norm = 1 - BM25_B + BM25_B * (index.avgLength > 0 ? len / index.avgLength : 1);
    let score = 0;
    let matched = 0;
    for (const t of terms) {
      const f = counts.get(t);
      if (!f) continue;
      matched += 1;
      score += (index.idf.get(t) ?? 0) * ((f * (BM25_K1 + 1)) / (f + BM25_K1 * norm));
    }
    if (score > 0) scored.push({ chunk, score, coverage: matched / terms.length, i });
  }
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.slice(0, k).map(({ chunk, score, coverage }) => ({ chunk, score, coverage }));
}

/** Scored chunks, best first. Chunks with score 0 are never returned. */
export function searchBm25(index: Bm25Index, query: string, k: number): { chunk: IndexChunk; score: number }[] {
  return searchBm25Detailed(index, query, k).map(({ chunk, score }) => ({ chunk, score }));
}
