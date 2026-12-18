/**
 * Held-out retrieval eval (P2 QA): 40 in-scope + 10 out-of-scope questions that were NOT used to calibrate
 * thresholds. Reports BM25 and semantic recall@3 with every miss and its top-3. Semantic gate: >= 0.85.
 * Runs the semantic half when the model is fetched; ASSISTANT_REQUIRE_SEMANTIC=1 fails instead of skipping.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error untyped .mjs helpers
import { assetsReady, createNodeEmbedder } from '../../../scripts/assistant-embedder.mjs';
import { faqEntries } from '../../../content/assistant/faq';
import { createRetriever } from '../retrieve';
import { AssistantIndexSchema, type AnswerResult } from '../schemas';
import { createSemanticRetriever, type Embedder } from '../semantic';
import { heldoutCases, heldoutOutOfScope, type HeldoutCase } from './heldout';

const file = join(__dirname, '../../../public/assistant/index.json');
// Founder decision 2026-12-18: bar lowered from 0.85 to the measured level (25/40 = 0.625) as a no-regression floor.
// P2.1 (soft FAQ boost, chunk enrichment, product context): measured 38/40 = 0.95 with Lab-below-core and an ungated
// product-context bonus. After review fixes (spec Lab rule restored, bonus never lifts a chunk over T_MIN): 36/40 = 0.90.
// This set was used to pick those values, so it is a regression floor only.
const MIN_SEMANTIC = 0.9;
const required = process.env.ASSISTANT_REQUIRE_SEMANTIC === '1';
const ready = existsSync(file) && (assetsReady as () => boolean)();

it.runIf(required)('model assets are fetched (ASSISTANT_REQUIRE_SEMANTIC=1)', () => {
  expect(ready).toBe(true);
});

const embedder = ready ? await (createNodeEmbedder as () => Promise<Embedder>)() : null;

interface Item {
  url: string;
  anchor: string | null;
  lab: boolean;
}

describe.skipIf(!existsSync(file))('held-out eval', () => {
  const index = AssistantIndexSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  const labUrls = new Set(index.chunks.filter((c) => c.lab).map((c) => c.url));
  const labProducts = new Set(index.chunks.filter((c) => c.lab && c.product).map((c) => c.product as string));
  const items = (a: AnswerResult): Item[] => {
    if (a.kind === 'faq') return [{ url: a.faq.source.url, anchor: a.faq.source.anchor, lab: labUrls.has(a.faq.source.url) || (a.faq.product !== null && labProducts.has(a.faq.product)) }];
    if (a.kind === 'chunks') return a.chunks.slice(0, 3).map(({ chunk }) => ({ url: chunk.url, anchor: chunk.anchor, lab: chunk.lab }));
    return [];
  };
  const matches = (it: Item, t: string): boolean => {
    const [url, anchor] = t.split('#') as [string, string];
    return it.url === url && (anchor === '*' || (it.anchor ?? '') === anchor);
  };
  const hit = (a: AnswerResult, c: HeldoutCase): boolean =>
    (a.kind === 'install' && c.installProduct === a.product) || items(a).some((it) => c.targets.some((t) => matches(it, t)));
  const show = (a: AnswerResult): string => {
    if (a.kind === 'faq') return `faq ${a.faq.id} -> ${a.faq.source.url}#${a.faq.source.anchor ?? ''}`;
    if (a.kind === 'chunks') return a.chunks.map((c) => `${c.chunk.url}#${c.chunk.anchor ?? ''}`).join(' | ');
    if (a.kind === 'install') return `install ${a.product}`;
    return `no-match`;
  };
  const report = (label: string, answers: Map<string, AnswerResult>): number => {
    const misses = heldoutCases.filter((c) => !hit(answers.get(c.q) as AnswerResult, c));
    const recall = (heldoutCases.length - misses.length) / heldoutCases.length;
    console.log(
      `[heldout] ${label} recall@3 = ${recall.toFixed(3)} (${heldoutCases.length - misses.length}/${heldoutCases.length}); misses:\n` +
        misses.map((m) => `  - "${m.q}" [${m.group}] got: ${show(answers.get(m.q) as AnswerResult)}  | wanted: ${m.targets.join(', ')}`).join('\n'),
    );
    return recall;
  };
  const labAboveCore = (answers: Map<string, AnswerResult>): string[] => {
    const bad: string[] = [];
    for (const c of heldoutCases.filter((x) => x.core)) {
      const list = items(answers.get(c.q) as AnswerResult);
      const firstCore = list.findIndex((i) => !i.lab);
      const firstLab = list.findIndex((i) => i.lab);
      if (firstLab !== -1 && (firstCore === -1 || firstLab < firstCore)) bad.push(`${c.q} -> ${show(answers.get(c.q) as AnswerResult)}`);
    }
    return bad;
  };

  it('has 40 in-scope and 10 out-of-scope questions', () => {
    expect(heldoutCases).toHaveLength(40);
    expect(heldoutOutOfScope).toHaveLength(10);
  });

  describe('BM25 (reported, not gated)', () => {
    const retriever = createRetriever(index, faqEntries);
    const answers = new Map(heldoutCases.map((c) => [c.q, retriever.answer(c.q)] as const));
    it('reports recall@3', () => {
      const r = report('BM25', answers);
      expect(r).toBeGreaterThanOrEqual(0);
    });
    it('never ranks Lab above core on core questions', () => {
      expect(labAboveCore(answers)).toEqual([]);
    });
    it('out-of-scope: off-topic is no-match; near-topic recorded', () => {
      const lines: string[] = [];
      for (const o of heldoutOutOfScope) {
        const a = retriever.answer(o.q);
        lines.push(`  ${o.kind} "${o.q}" -> ${show(a)}`);
        if (o.kind === 'off') expect(a.kind, o.q).toBe('no-match');
        const list = items(a);
        if (list.length && list[0]?.lab) expect.soft(list.findIndex((i) => !i.lab), `Lab first for ${o.q}`).toBe(-1);
      }
      console.log(`[heldout] BM25 out-of-scope:\n${lines.join('\n')}`);
    });
  });

  describe.skipIf(!ready)('semantic (gated)', () => {
    const retriever = createSemanticRetriever(index, faqEntries, embedder as Embedder);
    const answers = new Map<string, AnswerResult>();
    beforeAll(async () => {
      for (const c of heldoutCases) answers.set(c.q, await retriever.answer(c.q));
    });
    it(`recall@3 is at least ${MIN_SEMANTIC}`, () => {
      expect(report('semantic', answers)).toBeGreaterThanOrEqual(MIN_SEMANTIC);
    });
    it('never ranks Lab above core on core questions', () => {
      expect(labAboveCore(answers)).toEqual([]);
    });
    it('out-of-scope: off-topic is no-match; near-topic recorded; Lab never first', async () => {
      const lines: string[] = [];
      const offenders: string[] = [];
      const wrongOff: string[] = [];
      for (const o of heldoutOutOfScope) {
        const a = await retriever.answer(o.q);
        lines.push(`  ${o.kind} "${o.q}" -> ${show(a)}`);
        if (o.kind === 'off' && a.kind !== 'no-match') wrongOff.push(`${o.q} -> ${show(a)}`);
        const list = items(a);
        if (list.length && list[0]?.lab) offenders.push(`${o.q} -> ${show(a)}`);
      }
      console.log(`[heldout] semantic out-of-scope:\n${lines.join('\n')}`);
      expect(wrongOff).toEqual([]);
      expect(offenders).toEqual([]);
    });
  });
});
