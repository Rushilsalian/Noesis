/**
 * Semantic retrieval eval (spec §8): the same 50 questions as eval/eval.test.ts, answered by the real pinned
 * model over the real committed index, in Node (onnxruntime-node). Runs when the model files are fetched
 * (`pnpm -F main-site fetch:assistant`); set ASSISTANT_REQUIRE_SEMANTIC=1 (CI does) to fail instead of skipping.
 * Also checks that the committed index was built with the pinned model and that the query path matches it.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error untyped .mjs helpers
import { assetsReady, createNodeEmbedder, modelRefFromLock } from '../../scripts/assistant-embedder.mjs';
import { faqEntries } from '../../content/assistant/faq';
import { cosine, dequantizeRow } from './quantize';
import { AssistantIndexSchema, type AnswerResult } from './schemas';
import { createSemanticRetriever, decodeVectors, chunkEmbedText, type Embedder } from './semantic';
import { installCases, outOfScopeQuestions, retrievalCases, type RetrievalCase } from './eval/questions';

const file = join(__dirname, '../../public/assistant/index.json');
const MIN_RECALL = 0.9;
const required = process.env.ASSISTANT_REQUIRE_SEMANTIC === '1';
const ready = existsSync(file) && (assetsReady as () => boolean)();

it.runIf(required)('model assets are fetched (ASSISTANT_REQUIRE_SEMANTIC=1)', () => {
  expect(ready).toBe(true);
});

const embedder = ready ? await (createNodeEmbedder as () => Promise<Embedder>)() : null;

describe.skipIf(!ready)('retrieval eval (semantic, real index + model)', () => {
  const index = AssistantIndexSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  const embed = embedder as Embedder;
  const retriever = createSemanticRetriever(index, faqEntries, embed);
  const lock = (modelRefFromLock as () => { id: string; revision: string; assetVersion: string })();

  const labUrls = new Set(index.chunks.filter((c) => c.lab).map((c) => c.url));
  const labProducts = new Set(index.chunks.filter((c) => c.lab && c.product).map((c) => c.product as string));
  const isLabFaq = (product: string | null, url: string): boolean => labUrls.has(url) || (product !== null && labProducts.has(product));

  interface Item {
    url: string;
    anchor: string | null;
    lab: boolean;
    text: string;
  }
  const items = (a: AnswerResult): Item[] => {
    if (a.kind === 'faq') return [{ url: a.faq.source.url, anchor: a.faq.source.anchor, lab: isLabFaq(a.faq.product, a.faq.source.url), text: a.faq.answer }];
    if (a.kind === 'chunks') return a.chunks.slice(0, 3).map(({ chunk }) => ({ url: chunk.url, anchor: chunk.anchor, lab: chunk.lab, text: chunk.text }));
    return [];
  };
  const matches = (item: Item, target: string): boolean => {
    const [url, anchor] = target.split('#') as [string, string];
    return item.url === url && (anchor === '*' || (item.anchor ?? '') === anchor);
  };
  const hit = (a: AnswerResult, c: RetrievalCase): boolean => items(a).some((it) => c.targets.some((t) => matches(it, t)));
  const describeAnswer = (a: AnswerResult): string => {
    if (a.kind === 'faq') return `faq ${a.faq.id}`;
    if (a.kind === 'chunks') return a.chunks.map((c) => `${c.chunk.url}#${c.chunk.anchor ?? ''}`).join(' | ');
    return a.kind;
  };

  const answers = new Map<string, AnswerResult>();
  beforeAll(async () => {
    for (const c of retrievalCases) answers.set(c.q, await retriever.answer(c.q));
  });

  it('was built with the pinned model, and its vectors line up with the chunks', () => {
    expect(index.model).toMatchObject({ id: lock.id, revision: lock.revision, assetVersion: lock.assetVersion });
    expect(decodeVectors(index)).not.toBeNull();
  });

  it('the query embedder reproduces the stored vector of a chunk (Int8 round trip stays within 0.01 cosine)', async () => {
    const data = decodeVectors(index);
    if (!data) throw new Error('no vectors');
    for (const row of [0, Math.floor(index.chunks.length / 2), index.chunks.length - 1]) {
      const fresh = await embed(chunkEmbedText(index.chunks[row] as never));
      const stored = dequantizeRow(data.chunkData, data.chunkScales, row, data.dims);
      expect(1 - cosine(fresh, stored)).toBeLessThanOrEqual(0.01);
    }
  });

  it(`semantic recall@3 is at least ${MIN_RECALL}`, async () => {
    const misses = retrievalCases.filter((c) => !hit(answers.get(c.q) as AnswerResult, c));
    let installHits = 0;
    for (const c of installCases) {
      const a = await retriever.answer(c.q);
      if (a.kind === 'install' && a.product === c.product) installHits += 1;
    }
    const total = retrievalCases.length + installCases.length;
    const recall = (retrievalCases.length - misses.length + installHits) / total;
    console.log(
      `[eval] semantic recall@3 = ${recall.toFixed(3)} (${retrievalCases.length - misses.length + installHits}/${total}); ` +
        `misses: ${JSON.stringify(misses.map((m) => ({ q: m.q, got: describeAnswer(answers.get(m.q) as AnswerResult) })), null, 1)}`,
    );
    expect(recall).toBeGreaterThanOrEqual(MIN_RECALL);
  });

  it('never ranks a Lab result above a core result on core questions', () => {
    const offenders: string[] = [];
    for (const c of retrievalCases.filter((x) => x.core)) {
      const list = items(answers.get(c.q) as AnswerResult);
      const firstCore = list.findIndex((i) => !i.lab);
      const firstLab = list.findIndex((i) => i.lab);
      if (firstLab !== -1 && (firstCore === -1 || firstLab < firstCore)) offenders.push(`${c.q} -> ${describeAnswer(answers.get(c.q) as AnswerResult)}`);
    }
    expect(offenders).toEqual([]);
  });

  it('every Atlas access question carries the invite-only wording', () => {
    const atlas = retrievalCases.filter((c) => c.group === 'atlas');
    expect(atlas.length).toBeGreaterThan(0);
    const missing: string[] = [];
    for (const c of atlas) {
      for (const i of items(answers.get(c.q) as AnswerResult).filter((x) => x.url === '/products/atlas')) {
        if (/\b(access|get into|buy|try|preview)\b/i.test(c.q) && !/invite/i.test(i.text)) missing.push(`${c.q} -> ${i.anchor}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it.each(installCases.map((c) => [c.q, c.product] as const))('install intent: %s -> %s', async (q, product) => {
    const a = await retriever.answer(q);
    expect(a.kind).toBe('install');
    if (a.kind === 'install') expect(a.product).toBe(product);
  });

  it.each(outOfScopeQuestions.map((q) => [q] as const))('out of scope: %s -> no-match', async (q) => {
    const a = await retriever.answer(q);
    expect(a.kind, describeAnswer(a)).toBe('no-match');
    if (a.kind === 'no-match') expect(a.suggestions).toHaveLength(3);
  });

  it('every phrasing listed on a FAQ returns that FAQ', async () => {
    const wrong: string[] = [];
    for (const f of faqEntries) {
      for (const q of f.questions) {
        const a = await retriever.answer(q);
        if (a.kind !== 'faq' || a.faq.id !== f.id) wrong.push(`${q} -> ${a.kind === 'faq' ? a.faq.id : a.kind}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('answers a typo-ed or reworded FAQ question with the same FAQ (semantic, not exact)', async () => {
    const a = await retriever.answer('does lineage upload my schema anywhere?');
    expect(a.kind === 'faq' ? a.faq.id : a.kind).toBe('lineage-upload');
  });
});
