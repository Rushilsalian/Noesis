import { describe, expect, it } from 'vitest';
import { tokenize } from './bm25';
import { MAX_QUERY_CHARS } from './config';
import { fixtureChunks, fixtureFaqs, fixtureIndex } from './fixtures';
import { buildSemanticIndex } from './semantic-index';
import { chunkEmbedText, createSemanticRetriever, decodeVectors, productLabel } from './semantic';

const DIMS = 384;

/** Deterministic stand-in for the model: hashed bag of words, L2-normalised. Enough to exercise the rules. */
function hashedEmbedding(text: string): Float32Array {
  const v = new Float32Array(DIMS);
  for (const token of tokenize(text)) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) h = Math.imul(h ^ token.charCodeAt(i), 16777619);
    v[Math.abs(h) % DIMS] = (v[Math.abs(h) % DIMS] as number) + (h & 1 ? 1 : -1) + 0.0;
  }
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm) || 1;
  return v.map((x) => x / norm);
}

const model = { id: 'test/model', revision: 'a'.repeat(40), assetVersion: '0123abcd' };

describe('semantic retriever', () => {
  it('builds an index whose vector blocks decode to the right shapes', async () => {
    const index = await buildSemanticIndex(fixtureChunks, fixtureFaqs, model, async (t) => hashedEmbedding(t));
    expect(index.model).toMatchObject({ id: 'test/model', dims: 384, dtype: 'q8', assetVersion: '0123abcd' });
    const data = decodeVectors(index);
    expect(data).not.toBeNull();
    expect(data?.chunkData.length).toBe(fixtureChunks.length * DIMS);
    expect(data?.faqIds).toEqual(['lineage-upload', 'lineage-upload', 'embed-tenant', 'embed-tenant', 'gitql-beta', 'gitql-beta', 'atlas-access']);
    expect(decodeVectors(fixtureIndex)).toBeNull();
  });

  async function retriever(options = { tFaq: 0.45, tMin: 0.2 }) {
    const index = await buildSemanticIndex(fixtureChunks, fixtureFaqs, model, async (t) => hashedEmbedding(t));
    const calls: string[] = [];
    const r = createSemanticRetriever(index, fixtureFaqs, async (t) => (calls.push(t), hashedEmbedding(t)), options);
    return { r, calls };
  }

  it('answers an exact FAQ phrasing and install intent without embedding the query', async () => {
    const { r, calls } = await retriever();
    const exact = await r.answer('does lineage upload my database schema?');
    expect(exact.kind === 'faq' && exact.faq.id).toBe('lineage-upload');
    expect(await r.answer('how do I install lineage')).toEqual({ kind: 'install', product: 'lineage' });
    expect(calls).toEqual([]);
  });

  it('ignores install intent when a Lab product is named', async () => {
    const { r } = await retriever();
    expect((await r.answer('how do I install atlas')).kind).not.toBe('install');
  });

  it('answers a close paraphrase with one FAQ card, and a looser question with chunks', async () => {
    const { r } = await retriever();
    const faq = await r.answer('is the schema upload of lineage scan sent anywhere');
    expect(faq.kind).toBe('faq');
    const chunks = await r.answer('column lineage stored procedures tables views');
    expect(chunks.kind).toBe('chunks');
    if (chunks.kind === 'chunks') expect(chunks.chunks.length).toBeLessThanOrEqual(3);
  });

  it('keeps Lab chunks out of core answers unless the query names the Lab product', async () => {
    const { r } = await retriever({ tFaq: 0.99, tMin: 0.1 });
    const generic = await r.answer('map of tables and prices');
    expect(generic.kind).toBe('chunks');
    if (generic.kind === 'chunks') expect(generic.chunks.some((c) => c.chunk.lab)).toBe(false);
    const named = await r.answer('atlas map of micro-markets');
    expect(named.kind).toBe('chunks');
    if (named.kind === 'chunks') expect(named.chunks[0]?.chunk.product).toBe('atlas');
  });

  it('puts pricing chunks first for pricing questions', async () => {
    const { r } = await retriever({ tFaq: 0.99, tMin: 0.1 });
    const a = await r.answer('what is the price of embed branding plan');
    expect(a.kind).toBe('chunks');
    if (a.kind === 'chunks') expect(a.chunks[0]?.chunk.kind).toBe('pricing');
  });

  it('returns no-match with three nearest FAQs below the floor, and trims long queries', async () => {
    const { r, calls } = await retriever();
    const a = await r.answer(`capital of france weather forecast ${'x'.repeat(1000)}`);
    expect(a.kind).toBe('no-match');
    if (a.kind === 'no-match') expect(a.suggestions).toHaveLength(3);
    expect((calls[0] as string).length).toBeLessThanOrEqual(MAX_QUERY_CHARS);
    const empty = await r.answer('   ');
    expect(empty.kind).toBe('no-match');
  });

  it('prefixes chunk text with the product name unless the title already names it', () => {
    expect(chunkEmbedText({ title: 'Local scan, no upload', text: 'x.', product: 'lineage' })).toBe('Lineage: Local scan, no upload. x.');
    expect(chunkEmbedText({ title: 'GitQL: quickstart', text: 'x.', product: 'gitql' })).toBe('GitQL: quickstart. x.');
    expect(chunkEmbedText({ title: 'Pricing', text: 'x.', product: null })).toBe('Pricing. x.');
    expect(productLabel('gitql')).toBe('GitQL');
  });

  it('a FAQ under T_FAQ but over T_FAQ_SOFT is listed as a card instead of answering alone', async () => {
    const { r } = await retriever({ tFaq: 0.99, tMin: 0.2 });
    const a = await r.answer('does lineage upload schema');
    expect(a.kind).toBe('chunks');
    if (a.kind === 'chunks') expect(a.chunks.some((c) => c.chunk.faqId === 'lineage-upload')).toBe(true);
  });

  it('refuses an index without vectors', () => {
    expect(() => createSemanticRetriever(fixtureIndex, fixtureFaqs, async () => new Float32Array(DIMS))).toThrow();
  });
});
