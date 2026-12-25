import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isLabProduct } from '@noesis/shared';
import { getAllMarketingPaths, getBrandRegistry } from '../registry';
import {
  buildChunks,
  buildIndex,
  isIndexStale,
  serializeIndex,
  splitText,
  stripMarkdown,
  wordCount,
  MAX_WORDS,
  type ChunkSources,
  type ModelRef,
} from './chunker';
import { fixtureFaqs } from './fixtures';
import { AssistantIndexSchema } from './schemas';
import { buildSemanticIndex } from './semantic-index';

const longText = Array.from({ length: 30 }, (_, i) => `Sentence number ${i + 1} has exactly eight words in it.`).join(' ');

function fixtureSources(extra = ''): ChunkSources {
  return {
    products: [
      {
        slug: 'lineage',
        name: 'Lineage',
        oneLiner: 'Map your SQL.',
        headline: 'See every dependency.',
        problem: `Legacy code hides its dependencies.${extra}`,
        steps: [{ title: 'Scan', body: 'Run a scan.' }, { title: 'View', body: 'Open the map.' }, { title: 'Share', body: 'Share it.' }],
        features: [{ title: 'Column-level lineage', body: 'Down to the column.' }],
        audience: 'Data teams.',
        trustPoints: ['Read-only'],
        faq: [{ q: 'Does it upload?', a: 'No.' }],
        body: 'First **paragraph** with [a link](https://example.com).\nSecond paragraph.',
      },
      {
        slug: 'atlas',
        name: 'Atlas',
        oneLiner: 'Market maps.',
        headline: 'Maps.',
        problem: 'Prices are opaque.',
        steps: [{ title: 'a', body: 'b' }, { title: 'c', body: 'd' }, { title: 'e', body: 'f' }],
        features: [{ title: 'Heatmaps', body: 'Colour by price.' }],
        audience: 'Analysts.',
        trustPoints: [],
        lab: { stage: 'Research preview', summary: 'Invite-only.' },
        body: '',
      },
    ],
    labSlugs: new Set(['atlas']),
    lineageGuide: [{ id: 'install', title: '1. Install', body: 'Needs Python.', label: 'Install', code: 'uvx noesis-lineage --help\nuv tool install noesis-lineage' }],
    installSnippets: { 'lineage-uvx-mssql': { label: 'uvx', code: 'uvx --from x y' }, 'embed-install-npm': { label: 'npm', code: 'npm i noesis-embed' } },
    gitqlQuickstart: 'gitql init',
    llmsBody: '- [Lineage by Noesis](https://s.test/products/lineage): Live CLI.\n- [Pricing](https://s.test/pricing): Plans.\n- [Other](https://other.test/x): No.\n- [About](https://s.test/about)',
    siteUrl: 'https://s.test',
    corePricing: [{ slug: 'lineage', name: 'Lineage', price: 'Free', detail: 'Nothing to buy.' }],
    plans: [{ slug: 'starter', productSlug: 'embed', name: 'Embed Starter', monthlyInr: 2999, tagline: 'For SaaS.', features: ['10 dashboards'] }],
    pages: [{ url: '/about', anchor: 'meaning', title: 'What Noesis means.', paragraphs: ['Pure understanding.'] }],
    faqs: fixtureFaqs,
  };
}

describe('splitText', () => {
  it('keeps short text whole', () => {
    expect(splitText('One. Two.')).toEqual(['One. Two.']);
  });
  it('caps at 120 words with a one-sentence overlap', () => {
    const parts = splitText(longText);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(wordCount(p)).toBeLessThanOrEqual(MAX_WORDS);
    for (let i = 1; i < parts.length; i++) {
      const prev = (parts[i - 1] as string).split(/(?<=\.)\s+/);
      const first = (parts[i] as string).split(/(?<=\.)\s+/)[0];
      expect(first).toBe(prev[prev.length - 1]);
    }
    // everything is covered
    expect(parts.join(' ')).toContain('Sentence number 30');
  });
  it('splits a single over-long sentence by words', () => {
    const parts = splitText('word '.repeat(300));
    expect(parts.length).toBeGreaterThan(2);
    for (const p of parts) expect(wordCount(p)).toBeLessThanOrEqual(MAX_WORDS);
  });
  it('keeps code lines separate', () => {
    expect(splitText('uvx a\nuv tool b')).toEqual(['uvx a\nuv tool b']);
  });
});

describe('stripMarkdown', () => {
  it('removes markdown and MDX syntax', () => {
    expect(stripMarkdown('## Title\n**bold** and `code` and [link](https://x.y) <Foo bar="1" />\n- item')).toBe('Title\nbold and code and link \nitem'.replace(' \n', ' \n'));
  });
});

describe('buildChunks (fixture)', () => {
  const chunks = buildChunks(fixtureSources());

  it('is deterministic with unique `${url}#${anchor}:${n}` ids', () => {
    expect(buildChunks(fixtureSources())).toEqual(chunks);
    const ids = chunks.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of chunks) expect(c.id).toMatch(new RegExp(`^${c.url}#${c.anchor ?? ''}:\\d+$`));
    expect(chunks.filter((c) => c.anchor === 'problem').map((c) => c.id)).toEqual([
      '/products/lineage#problem:0', '/products/lineage#problem:1', '/products/lineage#problem:2',
      '/products/atlas#problem:0',
    ]);
  });

  it('flags Lab from the lab slug set only', () => {
    expect(chunks.filter((c) => c.product === 'atlas').every((c) => c.lab)).toBe(true);
    expect(chunks.filter((c) => c.product !== 'atlas').every((c) => !c.lab)).toBe(true);
  });

  it('builds faq chunks with faqId, and respects text limits', () => {
    const faq = chunks.filter((c) => c.kind === 'faq');
    expect(faq.map((c) => c.faqId)).toContain('lineage-upload');
    for (const c of chunks) {
      expect(c.text.length).toBeLessThanOrEqual(900);
      expect(wordCount(c.text)).toBeLessThanOrEqual(MAX_WORDS);
    }
  });

  it('strips markdown, uses the planned anchors and keeps only same-site llms links', () => {
    const anchors = new Set(chunks.map((c) => c.anchor));
    for (const a of ['how-it-works', 'feature-column-level-lineage', 'audience-trust', 'faq-does-it-upload', 'get-started-install', 'pricing-lineage', 'plan-starter', 'meaning']) {
      expect(anchors.has(a)).toBe(true);
    }
    expect(chunks.some((c) => c.text.includes('**') || c.text.includes('](') )).toBe(false);
    const llms = chunks.filter((c) => c.kind === 'llms');
    expect(llms.map((c) => c.url)).toEqual(['/products/lineage', '/pricing']);
    expect(chunks.find((c) => c.id.startsWith('/pricing#plan-starter'))?.text).toContain('₹2,999');
  });
});

describe('index staleness (--check logic)', () => {
  it('validates, then fails on a 1-character edit and passes after regeneration', () => {
    const index = buildIndex(buildChunks(fixtureSources()));
    expect(AssistantIndexSchema.safeParse(index).success).toBe(true);
    expect(index.model).toBeNull();
    expect(index.vectors).toBeNull();
    const json = serializeIndex(index);
    expect(isIndexStale(json, fixtureSources())).toBe(false);
    expect(isIndexStale(json, fixtureSources('!'))).toBe(true);
    const regenerated = serializeIndex(buildIndex(buildChunks(fixtureSources('!'))));
    expect(isIndexStale(regenerated, fixtureSources('!'))).toBe(false);
    expect(buildIndex(buildChunks(fixtureSources('!'))).sourceHash).not.toBe(index.sourceHash);
    expect(isIndexStale(null, fixtureSources())).toBe(true);
  });

  it('semantic index: stale on a content edit, a model pin change or a wrong vector shape, with no model needed', async () => {
    const model: ModelRef = { id: 'test/model', revision: 'b'.repeat(40), assetVersion: '01234567' };
    const embed = async (t: string): Promise<Float32Array> => Float32Array.from({ length: 384 }, (_, i) => Math.sin(t.length + i));
    const build = async (extra = ''): Promise<string> => {
      const src = fixtureSources(extra);
      return serializeIndex(await buildSemanticIndex(buildChunks(src), src.faqs, model, embed));
    };
    const json = await build();
    expect(isIndexStale(json, fixtureSources(), model)).toBe(false);
    expect(isIndexStale(json, fixtureSources('!'), model)).toBe(true); // 1-character content edit
    expect(isIndexStale(await build('!'), fixtureSources('!'), model)).toBe(false); // passes after regeneration
    expect(isIndexStale(json, fixtureSources(), { ...model, revision: 'c'.repeat(40) })).toBe(true);
    expect(isIndexStale(json, fixtureSources(), { ...model, assetVersion: '89abcdef' })).toBe(true);
    expect(isIndexStale(json, fixtureSources())).toBe(true); // BM25-only expectation vs a semantic file
    const broken = JSON.parse(json) as { scales: number[] };
    broken.scales.pop();
    expect(isIndexStale(JSON.stringify(broken), fixtureSources(), model)).toBe(true);
  });
});

const site = join(__dirname, '../..');
const sourcesReady = existsSync(join(site, 'content/assistant/faq.ts'));

describe.skipIf(!sourcesReady)('real content', () => {
  it('chunks every source: Lab flag matches isLabProduct, urls are real pages, index is fresh', async () => {
    // @ts-expect-error untyped .mjs script
    const { loadSources } = (await import('../../scripts/gen-assistant-index.mjs')) as {
      loadSources: () => Promise<{ sources: ChunkSources }>;
    };
    const { sources } = await loadSources();
    const chunks = buildChunks(sources);
    const registry = getBrandRegistry();
    const paths = new Set(getAllMarketingPaths(registry));
    for (const c of chunks) {
      expect(paths.has(c.url), `${c.id} -> ${c.url}`).toBe(true);
      const product = registry.products.find((p) => p.slug === c.product);
      expect(c.lab).toBe(product ? isLabProduct(product) : false);
    }
    expect(chunks.some((c) => c.kind === 'faq')).toBe(true);
    const file = join(site, 'public/assistant/index.json');
    // @ts-expect-error untyped .mjs script
    const { modelRefFromLock } = (await import('../../scripts/assistant-embedder.mjs')) as { modelRefFromLock: () => ModelRef };
    if (existsSync(file)) expect(isIndexStale(readFileSync(file, 'utf8'), sources, modelRefFromLock())).toBe(false);
  });
});
