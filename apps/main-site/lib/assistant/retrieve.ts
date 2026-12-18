/** BM25 answer logic (spec §4): install intent, FAQ first, ranked chunks, or no match. */
import { buildBm25, searchBm25, searchBm25Detailed, tokenize } from './bm25';
import { B_FAQ, B_FAQ_RATIO, B_MIN, B_MIN_COVERAGE, LAB_PENALTY, MAX_QUERY_CHARS, TOP_K } from './config';
import { detectInstallIntent } from './intent';
import type { AnswerResult, AssistantIndex, FaqEntry, IndexChunk } from './schemas';

export const PRICING_RE = /\b(?:pric\w*|cost\w*|plans?|pay|paid|payment|free(?! software)|cheap\w*|subscription|upi|inr|how much|billing|tier\w*)\b|₹/i;

/** Lowercase alphanumeric words joined by single spaces. Keeps stopwords, so "Who is X for?" and "What is X?" stay distinct. */
export const normalisePhrase = (s: string): string => (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).join(' ');

/** A query after the engine-independent steps: an answer already decided, or the traits needed for ranking. */
export type RoutedQuery =
  | { done: AnswerResult }
  | { done: null; query: string; labNamed: boolean; pricing: boolean };

export interface QueryRouter {
  route(rawQuery: string): RoutedQuery;
  readonly faqById: ReadonlyMap<string, FaqEntry>;
}

/**
 * The rules BM25 and semantic search share, in this order: trim to MAX_QUERY_CHARS, empty query, exact FAQ
 * phrasing, install intent (ignored when a Lab product is named), a bare product name. `scores` is what the
 * engine reports for answers decided here.
 */
export function createQueryRouter(
  index: AssistantIndex,
  faqs: readonly FaqEntry[],
  scores: { faq: number; chunk: number },
): QueryRouter {
  const faqById = new Map(faqs.map((f) => [f.id, f]));

  // Lab products are named by their slug.
  const labNames = new Set<string>();
  for (const c of index.chunks) {
    if (c.lab && c.product) for (const t of tokenize(c.product)) labNames.add(t); // stemmed like the query
  }
  const namesLabProduct = (queryTokens: ReadonlySet<string>): boolean => {
    for (const name of labNames) if (queryTokens.has(name)) return true;
    return false;
  };

  // Product slug (stemmed) -> its hero chunk, for queries that only name a product ("what is nook").
  const heroBySlug = new Map<string, IndexChunk>();
  for (const c of index.chunks) {
    if (c.kind === 'product' && c.product && c.anchor === 'problem' && c.url === `/products/${c.product}`) {
      const stems = tokenize(c.product);
      if (stems.length === 1 && !heroBySlug.has(stems[0] as string)) heroBySlug.set(stems[0] as string, c);
    }
  }

  // Normalised FAQ phrasing -> entry: a question typed exactly as listed always gets its own answer.
  const faqByQuestion = new Map<string, FaqEntry>();
  for (const f of faqs) for (const q of f.questions) if (!faqByQuestion.has(normalisePhrase(q))) faqByQuestion.set(normalisePhrase(q), f);
  // Product slug (stemmed) -> its "<slug>-what-is" FAQ, for bare names when the index has no hero chunk (FAQ-only fallback).
  const whatIsBySlug = new Map<string, FaqEntry>();
  for (const f of faqs) {
    const stems = f.product ? tokenize(f.product) : [];
    if (f.id === `${f.product}-what-is` && stems.length === 1) whatIsBySlug.set(stems[0] as string, f);
  }

  return {
    faqById,
    route(rawQuery: string): RoutedQuery {
      const query = rawQuery.trim().slice(0, MAX_QUERY_CHARS).trim();
      if (query === '') return { done: { kind: 'no-match', suggestions: faqs.slice(0, TOP_K) } };

      const exact = faqByQuestion.get(normalisePhrase(query));
      if (exact) return { done: { kind: 'faq', faq: exact, score: scores.faq } };

      const queryTokens = new Set(tokenize(query));
      const labNamed = namesLabProduct(queryTokens);
      const pricing = PRICING_RE.test(query);

      // Lab products have no install helper: answer from their content instead.
      const intent = detectInstallIntent(query);
      if (intent.install && !labNamed) return { done: { kind: 'install', product: intent.product } };

      // A bare product name: its hero chunk (BM25 under-scores names that appear on every chunk),
      // or its "what is" FAQ when the index has no product chunks.
      if (queryTokens.size === 1) {
        const name = [...queryTokens][0] as string;
        const hero = heroBySlug.get(name);
        if (hero) return { done: { kind: 'chunks', chunks: [{ chunk: hero, score: scores.chunk }] } };
        const whatIs = whatIsBySlug.get(name);
        if (whatIs) return { done: { kind: 'faq', faq: whatIs, score: scores.faq } };
      }
      return { done: null, query, labNamed, pricing };
    },
  };
}

export interface Retriever {
  answer(query: string): AnswerResult;
}

export interface RetrieverOptions {
  /** BM25 score for a FAQ to answer alone. Defaults to B_FAQ. */
  bFaq?: number;
  /** BM25 floor for content chunks. Defaults to B_MIN. */
  bMin?: number;
}

export function createRetriever(
  index: AssistantIndex,
  faqs: readonly FaqEntry[],
  options: RetrieverOptions = {},
): Retriever {
  const bFaq = options.bFaq ?? B_FAQ;
  const bMin = options.bMin ?? B_MIN;
  const bm25 = buildBm25(index.chunks);
  const router = createQueryRouter(index, faqs, { faq: bFaq, chunk: bMin });
  const faqById = router.faqById;
  const faqChunkCount = index.chunks.filter((c) => c.kind === 'faq').length;

  const suggest = (query: string): FaqEntry[] => {
    const out: FaqEntry[] = [];
    const seen = new Set<string>();
    const add = (id: string | undefined): void => {
      if (!id || seen.has(id) || out.length >= TOP_K) return;
      const f = faqById.get(id);
      if (!f) return;
      seen.add(id);
      out.push(f);
    };
    if (faqChunkCount > 0) {
      for (const hit of searchBm25(bm25, query, index.chunks.length)) {
        if (hit.chunk.kind === 'faq') add(hit.chunk.faqId);
      }
    }
    for (const f of faqs) add(f.id); // pad with the first FAQs
    return out;
  };

  return {
    answer(rawQuery: string): AnswerResult {
      const routed = router.route(rawQuery);
      if (routed.done) return routed.done;
      const { query, labNamed, pricing } = routed;

      const hits = searchBm25Detailed(bm25, query, index.chunks.length).map((h) => ({
        chunk: h.chunk,
        coverage: h.coverage,
        score: h.chunk.lab && !labNamed ? h.score * LAB_PENALTY : h.score,
      }));
      hits.sort((a, b) => b.score - a.score);

      // FAQ first.
      const faqHit = hits.find((h) => h.chunk.kind === 'faq' && h.chunk.faqId && faqById.has(h.chunk.faqId));
      const best = hits[0]?.score ?? 0;
      if (faqHit && faqHit.score >= bFaq && faqHit.score >= best * B_FAQ_RATIO && faqHit.coverage >= B_MIN_COVERAGE && faqHit.chunk.faqId) {
        const faq = faqById.get(faqHit.chunk.faqId);
        if (faq) return { kind: 'faq', faq, score: faqHit.score };
      }

      // Content chunks: one per source location, above the floor.
      let passing = hits.filter((h) => h.score >= bMin && h.coverage >= B_MIN_COVERAGE);
      const corePasses = passing.some((h) => !h.chunk.lab);
      if (corePasses && !labNamed) passing = passing.filter((h) => !h.chunk.lab);
      if (pricing) {
        const priced = passing.filter((h) => h.chunk.kind === 'pricing');
        const rest = passing.filter((h) => h.chunk.kind !== 'pricing');
        passing = [...priced, ...rest];
      }
      const seen = new Set<string>();
      const top: { chunk: IndexChunk; score: number }[] = [];
      for (const h of passing) {
        const key = `${h.chunk.url}#${h.chunk.anchor ?? ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        top.push({ chunk: h.chunk, score: h.score });
        if (top.length >= TOP_K) break;
      }
      if (top.length > 0) return { kind: 'chunks', chunks: top };

      return { kind: 'no-match', suggestions: suggest(query) };
    },
  };
}
