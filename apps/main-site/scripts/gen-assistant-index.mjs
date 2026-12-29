#!/usr/bin/env node
/**
 * Generates public/assistant/index.json for "Ask Noesis" (docs/specs/site-assistant.md §6).
 * Embeds every chunk and every FAQ phrasing with the pinned model (content/assistant/model.lock.json), Int8 per-row
 * scale. `gen` needs the fetched model (pnpm -F main-site fetch:assistant); `--check` does not.
 *
 * Sources: registry products, lineageGuide + installSnippets (content/snippets.ts), content/llms.ts,
 * content/pricing.ts + PLAN_DEFINITIONS (@noesis/shared), content/pages.ts, content/legal.ts and content/assistant/faq.ts.
 *
 * Usage (from apps/main-site):
 *   node --import ./scripts/ts-resolve.mjs scripts/gen-assistant-index.mjs [--check]
 * --check recomputes chunks, hash and vector shapes without the model and exits 1 when the committed file is stale;
 * it writes nothing.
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
  const { legalDocs, legalPlainText } = await load('content/legal.ts');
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
  // The /legal pages (founder decision 2026-12-18). Sections marked `indexed: false` (placeholders) stay out.
  const legalSections = legalDocs.flatMap((doc) =>
    doc.sections
      .filter((s) => s.indexed !== false)
      .map((s) => ({
        url: doc.url,
        anchor: s.anchor,
        title: `${doc.name}: ${s.title}`,
        paragraphs: s.paragraphs.map(legalPlainText),
        product: doc.product ?? null,
      })),
  );

  const faqs = faqEntries.map((f) => FaqEntrySchema.parse(f));
  return {
    sources: {
      products,
      labSlugs,
      lineageGuide: snippets.lineageGuide,
      installSnippets: Object.fromEntries(Object.entries(snippets.installSnippets).filter(([, s]) => s.indexed !== false)),
      gitqlQuickstart: snippets.gitqlQuickstartSnippet,
      llmsBody,
      siteUrl: SITE_URL,
      corePricing,
      plans,
      pages: [...pageSections, ...legalSections],
      faqs,
    },
    AssistantIndexSchema,
  };
}

/** Builds the validated semantic index (needs the fetched model). */
export async function generate() {
  const { sources, AssistantIndexSchema } = await loadSources();
  const { buildChunks, serializeIndex } = await load('lib/assistant/chunker.ts');
  const { buildSemanticIndex } = await load('lib/assistant/semantic-index.ts');
  const { createNodeEmbedder, modelRefFromLock } = await import('./assistant-embedder.mjs');
  const embed = await createNodeEmbedder();
  const index = await buildSemanticIndex(buildChunks(sources), sources.faqs, modelRefFromLock(), embed);
  AssistantIndexSchema.parse(index);
  return { json: serializeIndex(index), chunks: index.chunks.length, faqRows: index.faqVectors.faqIds.length, sourceHash: index.sourceHash };
}

/** True when the committed index is stale. Needs no model: chunks, hash, model pin and vector shapes are compared. */
export async function isStale() {
  const { sources } = await loadSources();
  const { isIndexStale } = await load('lib/assistant/chunker.ts');
  const { modelRefFromLock } = await import('./assistant-embedder.mjs');
  const current = existsSync(outFile) ? readFileSync(outFile, 'utf8') : null;
  return isIndexStale(current, sources, modelRefFromLock());
}

async function main() {
  if (process.argv.includes('--check')) {
    if (await isStale()) {
      console.error('public/assistant/index.json is stale or missing. Run: pnpm -F main-site fetch:assistant && pnpm -F main-site gen:assistant');
      process.exit(1);
    }
    const { assetVersion } = (await import('./fetch-assistant-model.mjs')).readLock();
    console.log(`assistant index up to date (model assets ${assetVersion})`);
    return;
  }
  const { json, chunks, faqRows, sourceHash } = await generate();
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, json);
  console.log(`wrote public/assistant/index.json: ${chunks} chunks + ${faqRows} FAQ phrasings embedded, ${json.length} bytes, ${sourceHash.slice(0, 12)}`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await main();
}
