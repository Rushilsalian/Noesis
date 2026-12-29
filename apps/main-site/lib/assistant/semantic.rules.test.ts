import { describe, expect, it } from 'vitest';
import { buildSemanticIndex } from './semantic-index';
import { createSemanticRetriever, type Embedder } from './semantic';
import type { FaqEntry, IndexChunk } from './schemas';

/**
 * Controlled embedder: text carrying a tag "[[x]]" maps to basis vector x; a query "q x=0.4 y=0.3" is the unit vector
 * with exactly those cosines to x and y (the rest sits on an unused axis). Lets the tests set cosines directly.
 */
const TAGS = ['core', 'lab', 'a', 'b', 'd', 'e', 'o', 'f1', 'fc1', 'zz'];
const DIMS = 384;
const embed: Embedder = async (text) => {
  const v = new Float32Array(DIMS);
  const tag = /\[\[(\w+)\]\]/.exec(text);
  if (tag) {
    v[TAGS.indexOf(tag[1] as string)] = 1;
    return v;
  }
  let used = 0;
  for (const m of text.matchAll(/\b(\w+)=([0-9.]+)/g)) {
    v[TAGS.indexOf(m[1] as string)] = Number(m[2]);
    used += Number(m[2]) ** 2;
  }
  v[100] = Math.sqrt(1 - used);
  return v;
};
const model = { id: 'test/model', revision: 'a'.repeat(40), assetVersion: '0123abcd' };

let n = 0;
function chunk(tag: string, init: Partial<IndexChunk>): IndexChunk {
  n += 1;
  return { id: `c${n}`, url: `/p/${tag}`, anchor: tag, title: `Title ${tag}`, product: null, lab: false, kind: 'product', tokens: 5, text: `[[${tag}]] text`, ...init };
}
const faq: FaqEntry = {
  id: 'f1',
  questions: ['[[f1]] question'],
  answer: 'answer',
  source: { url: '/p/fc1', anchor: 'fc1', title: 'FAQ' },
  product: 'embed',
};

async function retriever(chunks: IndexChunk[]) {
  const index = await buildSemanticIndex(chunks, [faq], model, embed);
  return createSemanticRetriever(index, [faq], embed, { tFaq: 0.8, tMin: 0.35, tFaqSoft: 0.5 });
}
const anchors = (a: Awaited<ReturnType<Awaited<ReturnType<typeof retriever>>['answer']>>): string[] =>
  a.kind === 'chunks' ? a.chunks.map((c) => c.chunk.anchor ?? '') : [];

describe('semantic Lab rule (spec §4)', () => {
  const chunks = [chunk('core', { product: 'embed' }), chunk('lab', { product: 'nook', lab: true })];

  it('shows no Lab chunk once a core chunk passes, however high the Lab chunk scores', async () => {
    const r = await retriever(chunks);
    // core 0.40 passes; lab 0.80 - 0.08 penalty = 0.72 would pass and outrank it if allowed.
    expect(anchors(await r.answer('q core=0.40 lab=0.80'))).toEqual(['core']);
  });

  it('allows the Lab chunk when the query names a Lab product', async () => {
    const r = await retriever(chunks);
    const a = anchors(await r.answer('about nook q core=0.50 lab=0.45'));
    expect(a).toEqual(['core', 'lab']);
  });

  it('shows Lab when no core chunk passes', async () => {
    const r = await retriever(chunks);
    expect(anchors(await r.answer('q core=0.10 lab=0.60'))).toEqual(['lab']);
  });
});

describe('semantic product context', () => {
  // Top-5 agree on "embed" (4 of 5, rank-weighted share 0.67); "o" is another product's chunk that leads.
  const chunks = [
    chunk('o', { product: 'lineage' }),
    chunk('a', { product: 'embed' }),
    chunk('b', { product: 'embed' }),
    chunk('d', { product: 'embed' }),
    chunk('e', { product: 'embed' }),
  ];

  it('reorders chunks that already pass T_MIN but never lifts one over it', async () => {
    const r = await retriever(chunks);
    // o 0.37 leads, a 0.36 passes; b 0.32 / d 0.31 / e 0.30 are below T_MIN: +0.05 would carry them over.
    const a = await r.answer('q o=0.37 a=0.36 b=0.32 d=0.31 e=0.30');
    expect(anchors(a)).toEqual(['a', 'o']);
  });

  it('does nothing when the query names a product', async () => {
    const r = await retriever(chunks);
    const a = await r.answer('embed q o=0.37 a=0.36 b=0.32 d=0.31 e=0.30');
    expect(anchors(a)).toEqual(['o', 'a']);
  });
});

describe('semantic soft FAQ boost', () => {
  const chunks = [chunk('fc1', { kind: 'faq', faqId: 'f1', product: 'embed' }), chunk('zz', { product: 'lineage' })];

  it('lifts a FAQ chunk whose phrasing is between T_FAQ_SOFT and T_FAQ, though the chunk text is far', async () => {
    const r = await retriever(chunks);
    const a = await r.answer('q f1=0.60 zz=0.45');
    expect(a.kind).toBe('chunks');
    expect(anchors(a)).toEqual(['fc1', 'zz']);
    if (a.kind === 'chunks') expect(a.chunks[0]?.score).toBeCloseTo(0.7, 1);
  });

  it('ignores a FAQ phrasing under T_FAQ_SOFT', async () => {
    const r = await retriever(chunks);
    expect(anchors(await r.answer('q f1=0.45 zz=0.45'))).toEqual(['zz']);
  });

  it('answers with the FAQ alone at T_FAQ', async () => {
    const r = await retriever(chunks);
    expect((await r.answer('q f1=0.85 zz=0.20')).kind).toBe('faq');
  });
});
