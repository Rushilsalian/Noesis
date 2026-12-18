'use client';

import { useEffect, useState } from 'react';
import { faqEntries } from '../../content/assistant/faq';
import { INDEX_URL } from '../../lib/assistant/config';
import { createRetriever } from '../../lib/assistant/retrieve';
import { AssistantIndexSchema, type AnswerResult, type AssistantIndex, type FaqEntry } from '../../lib/assistant/schemas';

export interface Engine {
  status: 'loading' | 'ready' | 'faq-only';
  answer: ((query: string) => AnswerResult) | null;
  /** FAQ ids whose source is a Noesis Lab product (drives the Lab badge on FAQ cards). */
  labFaqIds: ReadonlySet<string>;
}

/** Safety net only for the FAQ-only fallback, where the index (and its `lab` flags) is unavailable. */
const FALLBACK_LAB_PRODUCTS: ReadonlySet<string> = new Set(['atlas', 'nook', 'terra', 'patchwire', 'tandem']);

function faqOnlyIndex(faqs: readonly FaqEntry[]): AssistantIndex {
  return {
    version: 1,
    chunker: 'v1',
    sourceHash: '0'.repeat(64),
    model: null,
    vectors: null,
    scales: null,
    faqVectors: null,
    chunks: faqs.map((faq) => ({
      id: `${faq.source.url}#${faq.source.anchor ?? ''}:${faq.id}`,
      title: faq.source.title,
      url: faq.source.url,
      anchor: faq.source.anchor,
      product: faq.product,
      lab: faq.product !== null && FALLBACK_LAB_PRODUCTS.has(faq.product),
      kind: 'faq' as const,
      faqId: faq.id,
      text: `${faq.questions.join(' ')} ${faq.answer}`.slice(0, 900),
      tokens: 0,
    })),
  };
}

function labIds(index: AssistantIndex): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const chunk of index.chunks) {
    if (chunk.kind === 'faq' && chunk.lab && chunk.faqId) ids.add(chunk.faqId);
  }
  return ids;
}

function build(index: AssistantIndex, status: 'ready' | 'faq-only'): Engine {
  const retriever = createRetriever(index, faqEntries);
  return { status, answer: (query) => retriever.answer(query), labFaqIds: labIds(index) };
}

/**
 * Loads `index.json` once, when the panel first mounts (i.e. on first open) and nowhere else.
 * A failed fetch or a schema-invalid index falls back to FAQ-only retrieval with a PII-free console warning.
 */
export function useEngine(): Engine {
  const [engine, setEngine] = useState<Engine>({ status: 'loading', answer: null, labFaqIds: new Set() });

  useEffect(() => {
    const controller = new AbortController();
    const fallback = (reason: string): void => {
      console.warn(`[assistant] ${reason}; answering from the FAQ only`);
      if (!controller.signal.aborted) setEngine(build(faqOnlyIndex(faqEntries), 'faq-only'));
    };
    void (async () => {
      try {
        const res = await fetch(INDEX_URL, { signal: controller.signal, credentials: 'same-origin' });
        if (!res.ok) return fallback(`index request failed (${res.status})`);
        const parsed = AssistantIndexSchema.safeParse(await res.json());
        if (!parsed.success) return fallback('index failed validation');
        if (!controller.signal.aborted) setEngine(build(parsed.data, 'ready'));
      } catch (err) {
        if (controller.signal.aborted) return;
        fallback(err instanceof Error && err.name === 'SyntaxError' ? 'index is not valid JSON' : 'index could not be loaded');
      }
    })();
    return () => controller.abort();
  }, []);

  return engine;
}
