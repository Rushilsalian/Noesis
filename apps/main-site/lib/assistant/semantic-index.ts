/**
 * Build-time: embeds every chunk and every FAQ phrasing and returns the semantic index (spec §6).
 * Used by scripts/gen-assistant-index.mjs and the tests. Never imported by browser code.
 */
import { faqPhrasings, MODEL_DIMS, computeSourceHash, modelInfoFor, type ModelRef } from './chunker';
import { int8ToBase64, quantizeRows } from './quantize';
import { chunkEmbedText, type Embedder } from './semantic';
import type { AssistantIndex, FaqEntry, IndexChunk } from './schemas';

export async function buildSemanticIndex(
  chunks: readonly IndexChunk[],
  faqs: readonly FaqEntry[],
  model: ModelRef,
  embed: Embedder,
): Promise<AssistantIndex> {
  const chunkRows: Float32Array[] = [];
  for (const chunk of chunks) chunkRows.push(await embed(chunkEmbedText(chunk)));
  const phrasings = faqPhrasings(faqs);
  const faqRows: Float32Array[] = [];
  for (const q of phrasings.questions) faqRows.push(await embed(q));

  const c = quantizeRows(chunkRows, MODEL_DIMS);
  const f = quantizeRows(faqRows, MODEL_DIMS);
  return {
    version: 1,
    chunker: 'v1',
    sourceHash: computeSourceHash(chunks, model),
    model: modelInfoFor(model),
    chunks: [...chunks],
    vectors: int8ToBase64(c.data),
    scales: c.scales,
    faqVectors: { faqIds: phrasings.faqIds, vectors: int8ToBase64(f.data), scales: f.scales },
  };
}
