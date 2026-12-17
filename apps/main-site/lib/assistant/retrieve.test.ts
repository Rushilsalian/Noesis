import { describe, expect, it } from 'vitest';
import { fixtureFaqs, fixtureIndex } from './fixtures';
import { createRetriever } from './retrieve';

// The fixture corpus is tiny, so scores are low: use test thresholds instead of the calibrated ones.
const retriever = createRetriever(fixtureIndex, fixtureFaqs, { bFaq: 5, bMin: 1 });

describe('retriever', () => {
  it('routes install intent first and carries the product', () => {
    expect(retriever.answer('how do I install lineage')).toEqual({ kind: 'install', product: 'lineage' });
  });

  it('answers with a FAQ when the match is strong', () => {
    const r = retriever.answer('does Lineage upload my database schema');
    expect(r.kind).toBe('faq');
    if (r.kind === 'faq') {
      expect(r.faq.id).toBe('lineage-upload');
      expect(r.score).toBeGreaterThanOrEqual(5);
    }
  });

  it('returns up to 3 chunks with source info when no FAQ is strong enough', () => {
    const r = retriever.answer('column lineage stored procedures');
    expect(r.kind).toBe('chunks');
    if (r.kind === 'chunks') {
      expect(r.chunks.length).toBeLessThanOrEqual(3);
      expect(r.chunks[0]?.chunk.anchor).toBe('feature-column-level-lineage');
    }
  });

  it('never outranks core with Lab unless the query names a Lab product', () => {
    const generic = retriever.answer('map of tables and prices');
    expect(generic.kind).toBe('chunks');
    if (generic.kind === 'chunks') expect(generic.chunks.some((c) => c.chunk.lab)).toBe(false);
    const named = retriever.answer('atlas map of micro-markets');
    expect(named.kind).toBe('chunks');
    if (named.kind === 'chunks') expect(named.chunks[0]?.chunk.product).toBe('atlas');
  });

  it('ranks pricing chunks first for pricing questions', () => {
    const r = retriever.answer('what is the price of embed branding plan');
    expect(r.kind).toBe('chunks');
    if (r.kind === 'chunks') expect(r.chunks[0]?.chunk.kind).toBe('pricing');
  });

  it('returns no-match with 3 FAQ suggestions for out-of-scope questions', () => {
    const r = retriever.answer('capital of France weather forecast');
    expect(r.kind).toBe('no-match');
    if (r.kind === 'no-match') {
      expect(r.suggestions).toHaveLength(3);
      expect(new Set(r.suggestions.map((s) => s.id)).size).toBe(3);
    }
  });

  it('handles empty queries as no-match', () => {
    expect(retriever.answer('   ').kind).toBe('no-match');
  });

  it('caps the query at 300 characters', () => {
    // The relevant words sit after the cap, so they must be ignored.
    const q = `${'zzz '.repeat(80)} column lineage`;
    expect(q.length).toBeGreaterThan(300);
    expect(retriever.answer(q).kind).toBe('no-match');
  });
});
