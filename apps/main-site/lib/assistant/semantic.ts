/**
 * Semantic answer logic (spec §4): the same rules and the same `AnswerResult` as the BM25 retriever
 * (lib/assistant/retrieve.ts), with cosine similarity over the Int8 vectors in index.json.
 *
 * Order: trim, exact FAQ phrasing, install intent (not when a Lab product is named), bare product name,
 * then embed the query: best FAQ phrasing >= T_FAQ answers alone; otherwise chunks >= T_MIN with a Lab
 * penalty ("core above Lab unless a Lab product is named"), pricing chunks first for pricing questions;
 * otherwise no match with the three nearest FAQs. Pure: the embedder is injected (the worker passes the
 * transformers.js pipeline, tests and the build script pass the Node one).
 */
import { LAB_PENALTY_SEMANTIC, T_FAQ, T_MIN, TOP_K } from './config';
import { base64ToInt8, dotQuantized } from './quantize';
import { createQueryRouter } from './retrieve';
import type { AnswerResult, AssistantIndex, FaqEntry, IndexChunk } from './schemas';

/** Returns an L2-normalised embedding for `text` (mean pooling, normalised). */
export type Embedder = (text: string) => Promise<Float32Array>;

/** Text embedded for a chunk. Part of EMBED_RECIPE: change it and the recipe constant together. */
export function chunkEmbedText(chunk: Pick<IndexChunk, 'title' | 'text'>): string {
  return `${chunk.title}. ${chunk.text}`;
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
  const labPenalty = options.labPenalty ?? LAB_PENALTY_SEMANTIC;
  const router = createQueryRouter(index, faqs, { faq: 1, chunk: 1 });
  const faqById = router.faqById;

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

      const scored = index.chunks.map((chunk, row) => ({
        chunk,
        score: dotQuantized(data.chunkData, data.chunkScales, row, q) - (penalise && chunk.lab ? labPenalty : 0),
      }));
      scored.sort((a, b) => b.score - a.score);

      let passing = scored.filter((h) => h.score >= tMin);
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
        top.push(h);
        if (top.length >= TOP_K) break;
      }
      if (top.length > 0) return { kind: 'chunks', chunks: top };

      return { kind: 'no-match', suggestions: faqRank.slice(0, TOP_K).map((r) => r.faq) };
    },
  };
}
