/**
 * Regression for the BM25 thresholds in config.ts (B_FAQ, B_MIN, coverage, LAB_PENALTY) against the
 * generated index and real FAQs. Re-run `pnpm -F main-site gen:assistant` after content changes.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { faqEntries } from '../../content/assistant/faq';
import { createRetriever } from './retrieve';
import { AssistantIndexSchema } from './schemas';

const file = join(__dirname, '../../public/assistant/index.json');

const inScope: readonly (readonly [string, string])[] = [
  ['what does lineage do', '/products/lineage'],
  ['does lineage support postgres', '/products/lineage'],
  ['does lineage work with sql server', '/products/lineage'],
  ['is my schema uploaded anywhere', '/products/lineage'],
  ['can lineage show impact of changing a column', '/products/lineage'],
  ['what is the lineage mcp server', '/products/lineage'],
  ['is there a claude skill', '/products/lineage'],
  ['how to share a lineage report', '/products/lineage'],
  ['how do I embed dashboards in my saas', '/products/embed'],
  ['how does embed isolate tenants', '/products/embed'],
  ['which databases can embed connect to', '/products/embed'],
  ['can I white label dashboards', '/products/embed'],
  ['how much does embed cost', '/pricing'],
  ['what are the embed plans', '/pricing'],
  ['is gitql free', '/pricing'],
  ['what is gitql', '/products/gitql'],
  ['how is gitql different from flyway', '/products/gitql'],
  ['which engines does gitql support', '/products/gitql'],
  ['how do i monitor schema drift in ci', '/products/gitql'],
  ['what is atlas', '/products/atlas'],
  ['what cities does atlas cover', '/products/atlas'],
  ['what is noesis lab', '/lab'],
  ['what is nook', '/products/nook'],
  ['what does noesis mean', '/about'],
  ['how can I contact you', '/contact'],
];

const outOfScope = [
  'what is the weather in mumbai',
  'capital of france',
  'write me a poem about cats',
  'how do I learn javascript',
  'bitcoin price today',
];

describe.skipIf(!existsSync(file))('BM25 calibration (real index)', () => {
  const index = AssistantIndexSchema.parse(JSON.parse(existsSync(file) ? readFileSync(file, 'utf8') : '{}'));
  const retriever = createRetriever(index, faqEntries);

  const hits = (q: string, url: string): boolean => {
    const a = retriever.answer(q);
    return a.kind === 'faq' ? a.faq.source.url === url : a.kind === 'chunks' && a.chunks.some((c) => c.chunk.url === url);
  };

  it('recall@3 over the sample is at least 0.9', () => {
    const missed = inScope.filter(([q, url]) => !hits(q, url)).map(([q]) => q);
    expect(missed.length / inScope.length).toBeLessThanOrEqual(0.1);
  });

  it.each(outOfScope)('no match: %s', (q) => {
    const a = retriever.answer(q);
    expect(a.kind).toBe('no-match');
    if (a.kind === 'no-match') expect(a.suggestions).toHaveLength(3);
  });

  it('Lab chunks never appear for core questions', () => {
    for (const q of ['how does embed isolate tenants', 'which engines does gitql support', 'does lineage support postgres']) {
      const a = retriever.answer(q);
      if (a.kind === 'chunks') expect(a.chunks.some((c) => c.chunk.lab)).toBe(false);
    }
  });
});
