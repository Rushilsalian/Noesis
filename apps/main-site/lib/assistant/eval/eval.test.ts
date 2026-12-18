/**
 * P1 retrieval eval (BM25 only, spec section 8): recall@3 against the real generated index,
 * Lab-vs-core ordering, Atlas "invite" wording, install intent and out-of-scope no-match.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { faqEntries } from '../../../content/assistant/faq';
import { createRetriever } from '../retrieve';
import { AssistantIndexSchema, type AnswerResult } from '../schemas';
import { installCases, outOfScopeQuestions, retrievalCases, type RetrievalCase } from './questions';

const file = join(__dirname, '../../../public/assistant/index.json');
const MIN_RECALL = 0.75;

describe.skipIf(!existsSync(file))('retrieval eval (BM25, real index)', () => {
  it('every phrasing listed on a FAQ returns that FAQ', () => {
    const r = createRetriever(AssistantIndexSchema.parse(JSON.parse(readFileSync(file, 'utf8'))), faqEntries);
    const wrong: string[] = [];
    for (const f of faqEntries) {
      for (const q of f.questions) {
        const a = r.answer(q);
        if (a.kind !== 'faq' || a.faq.id !== f.id) wrong.push(`${q} -> ${a.kind === 'faq' ? a.faq.id : a.kind}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('install wording about a Lab product never opens the install helper', () => {
    const r = createRetriever(AssistantIndexSchema.parse(JSON.parse(readFileSync(file, 'utf8'))), faqEntries);
    for (const q of ['How do I install Atlas?', 'how to set up nook']) expect(r.answer(q).kind, q).not.toBe('install');
  });

  const index = AssistantIndexSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  const retriever = createRetriever(index, faqEntries);
  const labUrls = new Set(index.chunks.filter((c) => c.lab).map((c) => c.url));
  const isLabFaq = (product: string | null, url: string): boolean => labUrls.has(url) || (product !== null && labProducts.has(product));
  const labProducts = new Set(index.chunks.filter((c) => c.lab && c.product).map((c) => c.product as string));

  interface Item {
    url: string;
    anchor: string | null;
    lab: boolean;
    text: string;
  }

  /** The top-3 places an answer points at, in display order. */
  function items(a: AnswerResult): Item[] {
    if (a.kind === 'faq') {
      return [{ url: a.faq.source.url, anchor: a.faq.source.anchor, lab: isLabFaq(a.faq.product, a.faq.source.url), text: a.faq.answer }];
    }
    if (a.kind === 'chunks') {
      return a.chunks.slice(0, 3).map(({ chunk }) => ({ url: chunk.url, anchor: chunk.anchor, lab: chunk.lab, text: chunk.text }));
    }
    return [];
  }

  const matches = (item: Item, target: string): boolean => {
    const [url, anchor] = target.split('#') as [string, string];
    if (item.url !== url) return false;
    return anchor === '*' || (item.anchor ?? '') === anchor;
  };
  const hit = (a: AnswerResult, c: RetrievalCase): boolean => items(a).some((it) => c.targets.some((t) => matches(it, t)));

  const answers = new Map(retrievalCases.map((c) => [c.q, retriever.answer(c.q)] as const));

  it('has 50 questions in total, covering every area', () => {
    expect(retrievalCases.length + installCases.length).toBe(50);
    const groups = new Set(retrievalCases.map((c) => c.group));
    for (const g of ['lineage', 'embed', 'gitql', 'pricing', 'open-source', 'lab', 'atlas']) expect(groups.has(g as never)).toBe(true);
    expect(outOfScopeQuestions.length).toBeGreaterThanOrEqual(5);
  });

  it(`BM25 recall@3 is at least ${MIN_RECALL}`, () => {
    const misses = retrievalCases.filter((c) => !hit(answers.get(c.q) as AnswerResult, c));
    // Install questions count as hits when answered with the install helper for the right product.
    const installHits = installCases.filter((c) => {
      const a = retriever.answer(c.q);
      return a.kind === 'install' && a.product === c.product;
    });
    const total = retrievalCases.length + installCases.length;
    const recall = (retrievalCases.length - misses.length + installHits.length) / total;
    // Printed so the run records the actual score and every miss.
    console.log(
      `[eval] BM25 recall@3 = ${recall.toFixed(3)} (${retrievalCases.length - misses.length + installHits.length}/${total}); ` +
        `misses: ${JSON.stringify(misses.map((m) => ({ q: m.q, got: describe_(answers.get(m.q) as AnswerResult) })), null, 1)}`,
    );
    expect(recall).toBeGreaterThanOrEqual(MIN_RECALL);
  });

  it('never ranks a Lab result above a core result on core questions', () => {
    const offenders: string[] = [];
    for (const c of retrievalCases.filter((x) => x.core)) {
      const list = items(answers.get(c.q) as AnswerResult);
      const firstCore = list.findIndex((i) => !i.lab);
      const firstLab = list.findIndex((i) => i.lab);
      if (firstLab !== -1 && (firstCore === -1 || firstLab < firstCore)) offenders.push(`${c.q} -> ${describe_(answers.get(c.q) as AnswerResult)}`);
    }
    expect(offenders).toEqual([]);
  });

  it('every Atlas access question carries the invite-only wording', () => {
    const atlas = retrievalCases.filter((c) => c.group === 'atlas');
    expect(atlas.length).toBeGreaterThan(0);
    const missing: string[] = [];
    for (const c of atlas) {
      const a = answers.get(c.q) as AnswerResult;
      const atlasItems = items(a).filter((i) => i.url === '/products/atlas');
      for (const i of atlasItems) {
        // Only answers about getting access must state it; descriptive chunks are linked, not rewritten.
        if (/\b(access|get into|buy|try|preview)\b/i.test(c.q) && !/invite/i.test(i.text)) missing.push(`${c.q} -> ${i.anchor}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it.each(installCases.map((c) => [c.q, c.product] as const))('install intent: %s -> %s', (q, product) => {
    const a = retriever.answer(q);
    expect(a.kind).toBe('install');
    if (a.kind === 'install') expect(a.product).toBe(product);
  });

  // Known gap (reported): the install-intent regex has no "running/get started" words, so this
  // clearly install-shaped question falls through to BM25 chunks. Flip to a plain `it` when fixed.
  it('install intent: "How do I get Lineage running on Windows?" -> install lineage', () => {
    const a = retriever.answer('How do I get Lineage running on Windows?');
    expect(a.kind).toBe('install');
  });

  it.each(outOfScopeQuestions.map((q) => [q] as const))('out of scope: %s -> no-match', (q) => {
    const a = retriever.answer(q);
    expect(a.kind).toBe('no-match');
  });

  it('out-of-scope no-match results still offer up to 3 FAQ suggestions', () => {
    const a = retriever.answer(outOfScopeQuestions[0] as string);
    if (a.kind === 'no-match') {
      expect(a.suggestions.length).toBeGreaterThan(0);
      expect(a.suggestions.length).toBeLessThanOrEqual(3);
    }
  });
});

function describe_(a: AnswerResult): string {
  if (a.kind === 'faq') return `faq ${a.faq.id} -> ${a.faq.source.url}#${a.faq.source.anchor ?? ''}`;
  if (a.kind === 'chunks') return a.chunks.map((c) => `${c.chunk.url}#${c.chunk.anchor ?? ''}`).join(' | ');
  if (a.kind === 'install') return `install ${a.product}`;
  return 'no-match';
}
