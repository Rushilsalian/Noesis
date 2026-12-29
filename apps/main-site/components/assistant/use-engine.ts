'use client';

import { useEffect, useState } from 'react';
import { faqEntries } from '../../content/assistant/faq';
import { INDEX_URL } from '../../lib/assistant/config';
import { createRetriever, type Retriever } from '../../lib/assistant/retrieve';
import type { FromWorker, ToWorker } from '../../lib/assistant/worker-protocol';
import { AssistantIndexSchema, type AnswerResult, type AssistantIndex, type FaqEntry } from '../../lib/assistant/schemas';

export interface Engine {
  status: 'loading' | 'ready' | 'faq-only';
  /**
   * Stable for the life of the index. Resolves with `null` when a newer query superseded this one
   * (the caller must ignore it); otherwise the answer for exactly this query.
   */
  answer: ((query: string) => Promise<AnswerResult | null>) | null;
  /** True once loading has finished and the engine is on BM25 (no semantic search). Not set while the model loads. */
  basicSearch: boolean;
  /** True once the worker answers with semantic search. A change re-asks the current query (it may have had a BM25 answer). */
  semantic: boolean;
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

/** Spec §6 capability gate. Cheap, synchronous, no network. */
function semanticAllowed(index: AssistantIndex): boolean {
  if (typeof WebAssembly === 'undefined' || typeof Worker === 'undefined') return false;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 4) return false;
  const conn = nav.connection;
  if (conn?.saveData) return false;
  if (conn?.effectiveType && ['slow-2g', '2g', '3g'].includes(conn.effectiveType)) return false;
  return Boolean(index.model && index.vectors && index.faqVectors);
}

interface Pending {
  id: number;
  query: string;
  resolve: (result: AnswerResult | null) => void;
}

const INITIAL: Engine = { status: 'loading', answer: null, basicSearch: false, semantic: false, labFaqIds: new Set() };

/**
 * Loads `index.json` once, when the panel first mounts (i.e. on first open) and nowhere else.
 * A failed fetch or a schema-invalid index falls back to FAQ-only retrieval with a PII-free console warning.
 * With a valid index it starts the search worker (BM25 at once, semantic when the model is ready); if the worker
 * is unavailable or fails it answers with main-thread BM25. Query text is never logged.
 */
export function useEngine(): Engine {
  const [engine, setEngine] = useState<Engine>(INITIAL);

  useEffect(() => {
    const controller = new AbortController();
    let worker: Worker | null = null;
    let retriever: Retriever | null = null;
    let latest = 0;
    let pending: Pending | null = null;
    let index: AssistantIndex | null = null;

    const publish = (status: Engine['status'], basicSearch: boolean, answer: Engine['answer']): void => {
      if (controller.signal.aborted || !index) return;
      setEngine({ status, answer, basicSearch, semantic: false, labFaqIds: labIds(index) });
    };

    const fallback = (reason: string): void => {
      console.warn(`[assistant] ${reason}; answering from the FAQ only`);
      if (controller.signal.aborted) return;
      index = faqOnlyIndex(faqEntries);
      const r = createRetriever(index, faqEntries);
      publish('faq-only', false, (q) => Promise.resolve(r.answer(q)));
    };

    /** Main-thread BM25: no Worker support, or the worker failed. */
    const toMainThread = (): void => {
      if (!index || retriever) return;
      worker?.terminate();
      worker = null;
      retriever = createRetriever(index, faqEntries);
      const waiting = pending;
      pending = null;
      if (waiting) waiting.resolve(retriever.answer(waiting.query));
      publish('ready', true, answerMain);
    };

    const answerMain = (query: string): Promise<AnswerResult | null> => {
      const id = ++latest;
      const r = retriever;
      if (!r) return Promise.resolve(null);
      return Promise.resolve(id === latest ? r.answer(query) : null);
    };

    const answerWorker = (query: string): Promise<AnswerResult | null> => {
      if (retriever) return answerMain(query);
      const w = worker;
      if (!w) return Promise.resolve(null);
      const id = ++latest;
      pending?.resolve(null); // superseded
      return new Promise((resolve) => {
        pending = { id, query, resolve };
        const msg: ToWorker = { type: 'query', id, query };
        w.postMessage(msg);
      });
    };

    const startWorker = (parsed: AssistantIndex): void => {
      index = parsed;
      if (typeof Worker === 'undefined') return toMainThread();
      try {
        worker = new Worker(new URL('../../lib/assistant/assistant.worker.ts', import.meta.url), { type: 'module' });
      } catch {
        return toMainThread();
      }
      worker.onmessage = (event: MessageEvent<FromWorker>): void => {
        const msg = event.data;
        if (msg.type === 'answer') {
          // Only the latest query is ever answered; a stale id is dropped.
          if (pending && pending.id === msg.id) {
            const p = pending;
            pending = null;
            p.resolve(msg.result);
          }
        } else if (msg.type === 'status') {
          const semantic = msg.mode === 'semantic';
          // While the model loads BM25 already answers, so nothing extra is shown.
          const basic = !semantic && msg.reason !== 'loading-model';
          setEngine((prev) =>
            prev.basicSearch === basic && prev.semantic === semantic ? prev : { ...prev, basicSearch: basic, semantic },
          );
        } else {
          console.warn(`[assistant] worker ${msg.code}`);
          toMainThread();
        }
      };
      worker.onerror = (): void => {
        console.warn('[assistant] worker error');
        toMainThread();
      };
      const init: ToWorker = { type: 'init', index: parsed, semantic: semanticAllowed(parsed) };
      worker.postMessage(init);
      publish('ready', false, answerWorker);
    };

    void (async () => {
      try {
        const res = await fetch(INDEX_URL, { signal: controller.signal, credentials: 'same-origin' });
        if (!res.ok) return fallback(`index request failed (${res.status})`);
        const parsed = AssistantIndexSchema.safeParse(await res.json());
        if (!parsed.success) return fallback('index failed validation');
        if (!controller.signal.aborted) startWorker(parsed.data);
      } catch (err) {
        if (controller.signal.aborted) return;
        fallback(err instanceof Error && err.name === 'SyntaxError' ? 'index is not valid JSON' : 'index could not be loaded');
      }
    })();

    return () => {
      controller.abort();
      worker?.terminate();
      worker = null;
      pending?.resolve(null);
      pending = null;
    };
  }, []);

  return engine;
}
