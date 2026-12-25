/**
 * Held-out set 2 (no longer blind; see heldout2.ts): recall@3 for BM25 and semantic retrieval, every miss with
 * its top-3, out-of-scope results. Asserts that Lab never outranks core, that off-topic questions return no-match,
 * and a semantic no-regression floor. Semantic half runs when the model is fetched; ASSISTANT_REQUIRE_SEMANTIC=1
 * fails instead of skipping.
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
import { FIXES, heldout2Cases, heldout2OutOfScope, type Heldout2Case } from './heldout2';

const file = join(__dirname, '../../../public/assistant/index.json');
const required = process.env.ASSISTANT_REQUIRE_SEMANTIC === '1';
const MIN_SEMANTIC_HELDOUT2 = 36 / 49;
const indexReady = existsSync(file);
const modelReady = indexReady && (assetsReady as () => boolean)();

it.runIf(required)('model assets are fetched (ASSISTANT_REQUIRE_SEMANTIC=1)', () => {
  expect(modelReady).toBe(true);
});

const embedder = modelReady ? await (createNodeEmbedder as () => Promise<Embedder>)() : null;

interface Item {
  url: string;
  anchor: string | null;
  lab: boolean;
}

describe.skipIf(!indexReady)('held-out set 2 (no-regression floor)', () => {
  const index = AssistantIndexSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  const bm25 = createRetriever(index, faqEntries);
  const semantic = embedder ? createSemanticRetriever(index, faqEntries, embedder) : null;

  const labUrls = new Set(index.chunks.filter((c) => c.lab).map((c) => c.url));
  const labProducts = new Set(index.chunks.filter((c) => c.lab && c.product).map((c) => c.product as string));
  const isLabFaq = (product: string | null, url: string): boolean => labUrls.has(url) || (product !== null && labProducts.has(product));

  const items = (a: AnswerResult): Item[] => {
    if (a.kind === 'faq') return [{ url: a.faq.source.url, anchor: a.faq.source.anchor, lab: isLabFaq(a.faq.product, a.faq.source.url) }];
    if (a.kind === 'chunks') return a.chunks.slice(0, 3).map(({ chunk }) => ({ url: chunk.url, anchor: chunk.anchor, lab: chunk.lab }));
    return [];
  };
  const matches = (item: Item, target: string): boolean => {
    const [url, anchor] = target.split('#') as [string, string];
    return item.url === url && (anchor === '*' || (item.anchor ?? '') === anchor);
  };
  /** An install-helper answer counts as a hit when it is for the product the question's targets point at. */
  const hit = (a: AnswerResult, c: Heldout2Case): boolean => {
    if (a.kind === 'install') return c.targets.some((t) => t.startsWith(`/products/${a.product}#`));
    return items(a).some((it) => c.targets.some((t) => matches(it, t)));
  };
  const describeAnswer = (a: AnswerResult): string => {
    if (a.kind === 'faq') return `faq ${a.faq.id} -> ${a.faq.source.url}#${a.faq.source.anchor ?? ''}`;
    if (a.kind === 'chunks') return a.chunks.slice(0, 3).map((c) => `${c.chunk.url}#${c.chunk.anchor ?? ''}`).join(' | ');
    if (a.kind === 'install') return `install ${a.product}`;
    return 'no-match';
  };

  const report = (label: string, answers: Map<string, AnswerResult>): number => {
    const misses = heldout2Cases.filter((c) => !hit(answers.get(c.q) as AnswerResult, c));
    const byGroup: Record<string, string> = {};
    for (const g of new Set(heldout2Cases.map((c) => c.group))) {
      const all = heldout2Cases.filter((c) => c.group === g);
      byGroup[g] = `${all.filter((c) => !misses.includes(c)).length}/${all.length}`;
    }
    const n = heldout2Cases.length;
    console.log(
      `[heldout2] ${label} recall@3 = ${((n - misses.length) / n).toFixed(3)} (${n - misses.length}/${n}); by group ${JSON.stringify(byGroup)}; fixes ${FIXES.length}\n` +
        `misses:\n${misses.map((m) => `- [${m.group}] ${m.q}\n    want ${m.targets.join(', ')}\n    got  ${describeAnswer(answers.get(m.q) as AnswerResult)}`).join('\n')}`,
    );
    return (n - misses.length) / n;
  };

  const labOffenders = (answers: Map<string, AnswerResult>): string[] => {
    const offenders: string[] = [];
    for (const c of heldout2Cases.filter((x) => x.core)) {
      const a = answers.get(c.q) as AnswerResult;
      const list = items(a);
      const firstCore = list.findIndex((i) => !i.lab);
      const firstLab = list.findIndex((i) => i.lab);
      if (firstLab !== -1 && (firstCore === -1 || firstLab < firstCore)) offenders.push(`${c.q} -> ${describeAnswer(a)}`);
    }
    return offenders;
  };

  // 50 + 12 as written; one /legal/privacy question moved to out-of-scope (see FIXES).
  it('has 49 in-scope and 13 out-of-scope questions with the planned spread', () => {
    expect(heldout2Cases).toHaveLength(49);
    expect(heldout2OutOfScope).toHaveLength(13);
    const count = (g: string): number => heldout2Cases.filter((c) => c.group === g).length;
    expect([count('lineage'), count('embed'), count('gitql'), count('pricing'), count('open-source'), count('lab')]).toEqual([12, 12, 8, 8, 4, 5]);
    expect(heldout2OutOfScope.filter((o) => o.kind === 'off-topic')).toHaveLength(6);
  });

  describe('BM25', () => {
    const answers = new Map<string, AnswerResult>();
    beforeAll(() => {
      for (const c of heldout2Cases) answers.set(c.q, bm25.answer(c.q));
    });
    it('reports recall@3 and misses', () => report('BM25', answers));
    it('never ranks a Lab result above a core result on core questions', () => expect(labOffenders(answers)).toEqual([]));
    it('off-topic questions return no-match; near-topic results are reported', () => {
      const bad: string[] = [];
      const near: string[] = [];
      for (const o of heldout2OutOfScope) {
        const a = bm25.answer(o.q);
        if (o.kind === 'off-topic' && a.kind !== 'no-match') bad.push(`${o.q} -> ${describeAnswer(a)}`);
        if (o.kind === 'near-topic') near.push(`${o.q} -> ${describeAnswer(a)}`);
      }
      console.log(`[heldout2] BM25 near-topic results:\n${near.join('\n')}`);
      expect(bad).toEqual([]);
    });
  });

  describe.skipIf(!modelReady)('semantic', () => {
    const answers = new Map<string, AnswerResult>();
    beforeAll(async () => {
      for (const c of heldout2Cases) answers.set(c.q, await (semantic as NonNullable<typeof semantic>).answer(c.q));
    });
    // No-regression floor, measured 2026-12-18 after the coverage + matching work and its review fixes (36/49;
    // 33/49 before the work; 40/49 before the review restored the spec §4 Lab rule and stopped the product bonus
    // lifting chunks over T_MIN).
    // Not evidence of generalisation: FAQ phrasings added later overlap these questions. Never tune against it.
    it(`recall@3 is at least ${MIN_SEMANTIC_HELDOUT2.toFixed(3)} (reports misses)`, () => {
      expect(report('semantic', answers)).toBeGreaterThanOrEqual(MIN_SEMANTIC_HELDOUT2);
    });
    it('never ranks a Lab result above a core result on core questions', () => expect(labOffenders(answers)).toEqual([]));
    it('off-topic questions return no-match; near-topic results are reported', async () => {
      const bad: string[] = [];
      const near: string[] = [];
      for (const o of heldout2OutOfScope) {
        const a = await (semantic as NonNullable<typeof semantic>).answer(o.q);
        if (o.kind === 'off-topic' && a.kind !== 'no-match') bad.push(`${o.q} -> ${describeAnswer(a)}`);
        if (o.kind === 'near-topic') near.push(`${o.q} -> ${describeAnswer(a)}`);
      }
      console.log(`[heldout2] semantic near-topic results:\n${near.join('\n')}`);
      expect(bad).toEqual([]);
    });
  });
});
