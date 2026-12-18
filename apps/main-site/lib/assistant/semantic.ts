/**
 * Semantic answer logic (spec §4): the same rules and the same `AnswerResult` as the BM25 retriever
 * (lib/assistant/retrieve.ts), with cosine similarity over the Int8 vectors in index.json.
 *
 * Order: trim, exact FAQ phrasing, install intent (not when a Lab product is named), bare product name,
 * then embed the query: best FAQ phrasing >= T_FAQ answers alone; otherwise chunks >= T_MIN with a Lab
 * penalty (once a core chunk passes, Lab chunks are shown only when a Lab product is named), pricing chunks first for pricing questions;
 * otherwise no match with the three nearest FAQs. Between those: a FAQ phrasing >= T_FAQ_SOFT lifts its own chunk
 * (phrasing cosine + FAQ_CHUNK_BOOST), and when the query names no product the product the top chunks agree on gets a
 * small bonus (P2.1). Pure: the embedder is injected (the worker passes the
 * transformers.js pipeline, tests and the build script pass the Node one).
 */
import {
  FAQ_CHUNK_BOOST,
  LAB_PENALTY_SEMANTIC,
  PRODUCT_CONTEXT_BONUS,
  PRODUCT_CONTEXT_GATE,
  PRODUCT_CONTEXT_SHARE,
  T_FAQ,
  T_FAQ_SOFT,
  T_MIN,
  TOP_K,
} from './config';
import { base64ToInt8, dotQuantized } from './quantize';
import { createQueryRouter } from './retrieve';
import type { AnswerResult, AssistantIndex, FaqEntry, IndexChunk } from './schemas';

/** Returns an L2-normalised embedding for `text` (mean pooling, normalised). */
export type Embedder = (text: string) => Promise<Float32Array>;

/** Display name for a product slug, used to prefix chunk text ("GitQL" is the only slug that is not just capitalised). */
export function productLabel(slug: string): string {
  return slug === 'gitql' ? 'GitQL' : slug.charAt(0).toUpperCase() + slug.slice(1);
}

/**
 * Text embedded for a chunk: "<Product>: <title>. <text>", so short questions that omit the product name still land
 * (the product prefix is skipped when the title already names it). Part of EMBED_RECIPE: change both together.
 */
export function chunkEmbedText(chunk: Pick<IndexChunk, 'title' | 'text'> & { product?: string | null }): string {
  const name = chunk.product ? productLabel(chunk.product) : null;
  const title = name && !chunk.title.toLowerCase().includes(name.toLowerCase()) ? `${name}: ${chunk.title}` : chunk.title;
  return `${title}. ${chunk.text}`;
}

/** Decoded vectors, ready for scoring. */
export interface SemanticData {
  dims: number;
  chunkData: Int8Array;
  chunkScales: readonly number[];
  faqIds: readonly string[];
  faqData: Int8Array;
  faqScales: readonly number[];
}

/** Decodes and shape-checks the vectors of an index. Returns null when the index is BM25 only or inconsistent. */
export function decodeVectors(index: AssistantIndex): SemanticData | null {
  const { model, vectors, scales, faqVectors } = index;
  if (!model || !vectors || !scales || !faqVectors) return null;
  const dims = model.dims;
  const chunkData = base64ToInt8(vectors);
  const faqData = base64ToInt8(faqVectors.vectors);
  if (chunkData.length !== index.chunks.length * dims || scales.length !== index.chunks.length) return null;
  if (faqData.length !== faqVectors.faqIds.length * dims || faqVectors.scales.length !== faqVectors.faqIds.length) return null;
  return { dims, chunkData, chunkScales: scales, faqIds: faqVectors.faqIds, faqData, faqScales: faqVectors.scales };
}

export interface SemanticOptions {
  tFaq?: number;
  tMin?: number;
  tFaqSoft?: number;
  labPenalty?: number;
}

export interface SemanticRetriever {
  answer(query: string): Promise<AnswerResult>;
}

export function createSemanticRetriever(
  index: AssistantIndex,
  faqs: readonly FaqEntry[],
  embed: Embedder,
  options: SemanticOptions = {},
): SemanticRetriever {
  const data = decodeVectors(index);
  if (!data) throw new Error('index has no usable vectors');
  const tFaq = options.tFaq ?? T_FAQ;
  const tMin = options.tMin ?? T_MIN;
  const tFaqSoft = options.tFaqSoft ?? T_FAQ_SOFT;
  const labPenalty = options.labPenalty ?? LAB_PENALTY_SEMANTIC;
  const router = createQueryRouter(index, faqs, { faq: 1, chunk: 1 });
  const faqById = router.faqById;

  // Product slugs named in a query (case-insensitive word match).
  const productSlugs = new Set<string>();
  for (const c of index.chunks) if (c.product) productSlugs.add(c.product.toLowerCase());
  const namesProduct = (query: string): boolean => (query.toLowerCase().match(/[a-z0-9]+/g) ?? []).some((w) => productSlugs.has(w));

  // A FAQ is "Lab" when the chunk built from it is.
  const labFaq = new Set<string>();
  for (const c of index.chunks) if (c.kind === 'faq' && c.lab && c.faqId) labFaq.add(c.faqId);

  /** Best cosine per FAQ id over all of its phrasings, highest first. */
  const rankFaqs = (q: Float32Array, penalise: boolean): { faq: FaqEntry; score: number }[] => {
    const best = new Map<string, number>();
    data.faqIds.forEach((id, row) => {
      const score = dotQuantized(data.faqData, data.faqScales, row, q) - (penalise && labFaq.has(id) ? labPenalty : 0);
      if (score > (best.get(id) ?? -Infinity)) best.set(id, score);
    });
    const out: { faq: FaqEntry; score: number }[] = [];
    for (const [id, score] of best) {
      const faq = faqById.get(id);
      if (faq) out.push({ faq, score });
    }
    return out.sort((a, b) => b.score - a.score);
  };

  return {
    async answer(rawQuery: string): Promise<AnswerResult> {
      const routed = router.route(rawQuery);
      if (routed.done) return routed.done;
      const { query, labNamed, pricing } = routed;

      const q = await embed(query);
      if (q.length !== data.dims) throw new Error('embedding has the wrong width');
      const penalise = !labNamed;

      const faqRank = rankFaqs(q, penalise);
      const topFaq = faqRank[0];
      if (topFaq && topFaq.score >= tFaq) return { kind: 'faq', faq: topFaq.faq, score: topFaq.score };

      // Soft FAQ hits: a FAQ that did not clear T_FAQ still lifts its own chunk.
      const faqScore = new Map(faqRank.map((r) => [r.faq.id, r.score] as const));
      const scored = index.chunks.map((chunk, row) => {
        let score = dotQuantized(data.chunkData, data.chunkScales, row, q) - (penalise && chunk.lab ? labPenalty : 0);
        const viaFaq = chunk.faqId ? faqScore.get(chunk.faqId) : undefined;
        if (viaFaq !== undefined && viaFaq >= tFaqSoft) score = Math.max(score, viaFaq + FAQ_CHUNK_BOOST);
        return { chunk, score };
      });
      scored.sort((a, b) => b.score - a.score);

      // Product context: no product named, and the best chunks agree on one. The bonus only reorders chunks that
      // already pass T_MIN; it never lifts one over the floor.
      if ((scored[0]?.score ?? 0) >= PRODUCT_CONTEXT_GATE && !namesProduct(query)) {
        const votes = new Map<string, number>();
        let total = 0;
        scored.slice(0, 5).forEach((h, i) => {
          total += 5 - i;
          if (h.chunk.product) votes.set(h.chunk.product, (votes.get(h.chunk.product) ?? 0) + (5 - i));
        });
        const winner = [...votes].sort((a, b) => b[1] - a[1])[0];
        if (winner && winner[1] / total >= PRODUCT_CONTEXT_SHARE) {
          for (const h of scored) if (h.chunk.product === winner[0] && h.score >= tMin) h.score += PRODUCT_CONTEXT_BONUS;
          scored.sort((a, b) => b.score - a.score);
        }
      }

      let passing = scored.filter((h) => h.score >= tMin);
      const corePasses = passing.some((h) => !h.chunk.lab);
      if (corePasses && !labNamed) passing = passing.filter((h) => !h.chunk.lab); // spec §4: same as BM25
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
        top.push(h);
        if (top.length >= TOP_K) break;
      }
      if (top.length > 0) return { kind: 'chunks', chunks: top };

      return { kind: 'no-match', suggestions: faqRank.slice(0, TOP_K).map((r) => r.faq) };
    },
  };
}
