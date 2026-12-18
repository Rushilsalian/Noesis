#!/usr/bin/env node
/**
 * Generates public/assistant/index.json for "Ask Noesis" (docs/specs/site-assistant.md §6).
 * P1: BM25 only, so model, vectors and scales are null and no ML dependency is needed.
 *
 * Sources: registry products, lineageGuide + installSnippets (content/snippets.ts), content/llms.ts,
 * content/pricing.ts + PLAN_DEFINITIONS (@noesis/shared), content/pages.ts and content/assistant/faq.ts.
 *
 * Usage (from apps/main-site):
 *   node --import ./scripts/ts-resolve.mjs scripts/gen-assistant-index.mjs [--check]
 * --check recomputes the index and exits 1 when the committed file is stale; it writes nothing.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const site = resolve(here, '..');
export const outFile = join(site, 'public/assistant/index.json');

const load = (rel) => import(pathToFileURL(join(site, rel)).href);

/** Loads every source and returns the `ChunkSources` the chunker expects. */
export async function loadSources() {
  const { loadBrandRegistry } = await load('lib/registry.ts');
  const { isLabProduct, PLAN_DEFINITIONS } = await import('@noesis/shared');
  const snippets = await load('content/snippets.ts');
  const { llmsBody } = await load('content/llms.ts');
  const pricing = await load('content/pricing.ts');
  const pages = await load('content/pages.ts');
  const { faqEntries } = await load('content/assistant/faq.ts');
  const { SITE_URL } = await load('lib/site-config.ts');
  const { AssistantIndexSchema, FaqEntrySchema } = await load('lib/assistant/schemas.ts');

  const registry = loadBrandRegistry(join(site, 'content'));
  const products = registry.products.map((p) => ({
    slug: p.slug,
    name: p.name,
    oneLiner: p.oneLiner,
    headline: p.headline,
    problem: p.problem,
    steps: p.steps,
    features: p.features,
    audience: p.audience,
    trustPoints: p.trustPoints,
    faq: p.faq,
    lab: p.lab,
    body: p.body,
  }));
  const labSlugs = new Set(registry.products.filter((p) => isLabProduct(p)).map((p) => p.slug));

  const nameOf = (slug) => registry.products.find((p) => p.slug === slug)?.name ?? slug;
  const corePricing = Object.entries(pricing.corePricing).map(([slug, v]) => ({
    slug,
    name: nameOf(slug),
    price: v.price,
    detail: v.detail,
  }));
  // The plans shown on /pricing: the Embed workspace plans.
  const plans = ['free', 'starter', 'growth'].map((slug) => PLAN_DEFINITIONS[slug]);

  const pageSections = [
    ['/about', pages.aboutSections],
    ['/open-source', pages.openSourceSections],
    ['/lab', pages.labSections],
  ].flatMap(([url, sections]) => sections.map((s) => ({ url, anchor: s.anchor, title: s.title, paragraphs: s.paragraphs })));

  const faqs = faqEntries.map((f) => FaqEntrySchema.parse(f));
  return {
    sources: {
      products,
      labSlugs,
      lineageGuide: snippets.lineageGuide,
      installSnippets: snippets.installSnippets,
      gitqlQuickstart: snippets.gitqlQuickstartSnippet,
      llmsBody,
      siteUrl: SITE_URL,
      corePricing,
      plans,
      pages: pageSections,
      faqs,
    },
    AssistantIndexSchema,
  };
}

/** Builds the validated index file content from the current sources. */
export async function generate() {
  const { sources, AssistantIndexSchema } = await loadSources();
  const { buildChunks, buildIndex, serializeIndex } = await load('lib/assistant/chunker.ts');
  const index = buildIndex(buildChunks(sources));
  AssistantIndexSchema.parse(index);
  return { json: serializeIndex(index), chunks: index.chunks.length, sourceHash: index.sourceHash };
}

async function main() {
  const check = process.argv.includes('--check');
  const { json, chunks, sourceHash } = await generate();
  if (check) {
    const current = existsSync(outFile) ? readFileSync(outFile, 'utf8') : null;
    if (current !== json) {
      console.error('public/assistant/index.json is stale or missing. Run: pnpm -F main-site gen:assistant');
      process.exit(1);
    }
    console.log(`assistant index up to date (${chunks} chunks, ${sourceHash.slice(0, 12)})`);
    return;
  }
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, json);
  console.log(`wrote public/assistant/index.json: ${chunks} chunks, ${json.length} bytes, ${sourceHash.slice(0, 12)}`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await main();
}
