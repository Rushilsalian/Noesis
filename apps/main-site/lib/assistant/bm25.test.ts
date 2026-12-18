import { describe, expect, it } from 'vitest';
import { buildBm25, searchBm25, tokenize } from './bm25';
import { fixtureChunks } from './fixtures';

describe('tokenize', () => {
  it('lowercases, drops stopwords and strips plurals', () => {
    expect(tokenize('What are the Plans?')).toEqual(['plan']);
  });
  it('maps SQL Server synonyms', () => {
    for (const q of ['mssql', 'T-SQL', 'sqlserver', 'MSSQL']) expect(tokenize(q)).toEqual(['sql', 'server']);
  });
  it('maps postgres synonyms', () => {
    expect(tokenize('pg')).toEqual(['postgresql']);
    expect(tokenize('Postgres')).toEqual(['postgresql']);
    expect(tokenize('PostgreSQL')).toEqual(['postgresql']);
  });
  it('maps dashboards to embed', () => {
    expect(tokenize('dashboards')).toContain('embed');
  });
});

describe('searchBm25', () => {
  const index = buildBm25(fixtureChunks);
  it('ranks the relevant chunk first', () => {
    const hits = searchBm25(index, 'column lineage', 3);
    expect(hits[0]?.chunk.anchor).toBe('feature-column-level-lineage');
    expect(hits[0]?.score).toBeGreaterThan(0);
  });
  it('finds SQL Server content through a synonym', () => {
    const hits = searchBm25(index, 'mssql stored procedures', 3);
    expect(hits[0]?.chunk.product).toBe('lineage');
  });
  it('returns scores in descending order, at most k, and nothing for unknown words', () => {
    const hits = searchBm25(index, 'embed price plan', 2);
    expect(hits.length).toBeLessThanOrEqual(2);
    for (let i = 1; i < hits.length; i++) expect(hits[i - 1]!.score).toBeGreaterThanOrEqual(hits[i]!.score);
    expect(searchBm25(index, 'zzzz qqqq', 3)).toEqual([]);
    expect(searchBm25(index, '', 3)).toEqual([]);
  });
  it('handles an empty index', () => {
    expect(searchBm25(buildBm25([]), 'lineage', 3)).toEqual([]);
  });
});
