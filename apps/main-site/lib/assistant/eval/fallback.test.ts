/**
 * FAQ-only fallback (use-engine.ts `faqOnlyIndex`, used when index.json fails to load or validate).
 * The index is rebuilt here exactly as the engine builds it, so this exercises the same retrieval path.
 */
import { describe, expect, it } from 'vitest';
import { faqEntries } from '../../../content/assistant/faq';
import { createRetriever } from '../retrieve';
import type { AssistantIndex } from '../schemas';

const LAB = new Set(['atlas', 'nook', 'terra', 'patchwire', 'tandem']);

const index: AssistantIndex = {
  version: 1,
  chunker: 'v1',
  sourceHash: '0'.repeat(64),
  model: null,
  vectors: null,
  scales: null,
  faqVectors: null,
  chunks: faqEntries.map((faq) => ({
    id: `${faq.source.url}#${faq.source.anchor ?? ''}:${faq.id}`,
    title: faq.source.title,
    url: faq.source.url,
    anchor: faq.source.anchor,
    product: faq.product,
    lab: faq.product !== null && LAB.has(faq.product),
    kind: 'faq' as const,
    faqId: faq.id,
    text: `${faq.questions.join(' ')} ${faq.answer}`.slice(0, 900),
    tokens: 0,
  })),
};

describe('FAQ-only fallback', () => {
  const retriever = createRetriever(index, faqEntries);

  it("answers each FAQ's own first question with a FAQ card or content, never no-match", () => {
    const noMatch = faqEntries.filter((f) => retriever.answer(f.questions[0] as string).kind === 'no-match').map((f) => f.questions[0]);
    expect(noMatch).toEqual([]);
  });

  it('answers exact product questions from the matching FAQ source', () => {
    for (const [q, id] of [
      ['Does Lineage upload my data?', 'lineage-upload'],
      ['Which engines does GitQL support?', 'gitql-engines'],
    ] as const) {
      const faq = faqEntries.find((f) => f.id === id);
      const a = retriever.answer(q);
      const first = a.kind === 'faq' ? a.faq.source : a.kind === 'chunks' ? a.chunks[0]?.chunk : undefined;
      expect(`${first?.url}#${first?.anchor}`, q).toBe(`${faq?.source.url}#${faq?.source.anchor}`);
    }
  });

  it('still returns no-match for out-of-scope questions', () => {
    expect(retriever.answer('Who won the cricket match last night?').kind).toBe('no-match');
  });
});
