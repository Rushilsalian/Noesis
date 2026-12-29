/**
 * Chunker v1 (spec §6 "Chunking rules"). Pure: takes already-loaded source data, returns chunks and
 * the index. Used by scripts/gen-assistant-index.mjs and the tests. Build-time only (never in a browser
 * bundle); erasable TypeScript only so Node can run it directly.
 */
import { createHash } from 'node:crypto';
import { anchorSlug } from '../../content/assistant/anchors';
import { EMBED_RECIPE } from './config';
import { AssistantIndexSchema, type AssistantIndex, type ChunkKind, type FaqEntry, type IndexChunk, type ModelInfo } from './schemas';

export const CHUNKER_VERSION = 'v1' as const;
export const MAX_WORDS = 120;
export const MAX_TEXT_CHARS = 900;

// ---------------------------------------------------------------- text helpers

/** Strips markdown and MDX syntax down to plain text; code fences keep their content, line by line. */
export function stripMarkdown(input: string): string {
  return input
    .replace(/^import\s.+$/gm, '')
    .replace(/^export\s.+$/gm, '')
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
    .replace(/^```.*$/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Sentence units: split on sentence-ending punctuation followed by space, and on newlines (code lines). */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    for (const part of t.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(\[])/)) {
      const p = part.trim();
      if (p) out.push(p);
    }
  }
  return out;
}

export function wordCount(text: string): number {
  const t = text.trim();
  return t === '' ? 0 : t.split(/\s+/).length;
}

function capWords(text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const parts: string[] = [];
  for (let i = 0; i < words.length; i += max) parts.push(words.slice(i, i + max).join(' '));
  return parts;
}

/**
 * Splits text into pieces of at most `maxWords` words on sentence boundaries; each piece after the
 * first starts with the last sentence of the previous one (1-sentence overlap).
 */
export function splitText(text: string, maxWords: number = MAX_WORDS): string[] {
  const clean = stripMarkdown(text);
  if (wordCount(clean) <= maxWords && clean.length <= MAX_TEXT_CHARS) return clean ? [clean] : [];
  const sep = clean.includes('\n') ? '\n' : ' '; // keep code on separate lines
  // Break over-long sentences first so nothing exceeds the cap.
  const sentences = splitSentences(clean).flatMap((s) => (wordCount(s) > maxWords ? capWords(s, maxWords) : [s]));
  const pieces: string[] = [];
  let current: string[] = [];
  let count = 0;
  let fresh = 0; // sentences in `current` not yet emitted in an earlier piece
  const flush = (): void => {
    if (fresh > 0) pieces.push(current.join(sep));
  };
  for (const s of sentences) {
    const w = wordCount(s);
    if (current.length > 0 && (count + w > maxWords || current.join(sep).length + s.length + 1 > MAX_TEXT_CHARS)) {
      flush();
      const last = current[current.length - 1] as string;
      current = fresh > 0 && wordCount(last) + w <= maxWords ? [last] : [];
      count = current.length > 0 ? wordCount(last) : 0;
      fresh = 0;
    }
    current.push(s);
    count += w;
    fresh += 1;
  }
  flush();
  return pieces.map((p) => (p.length > MAX_TEXT_CHARS ? p.slice(0, MAX_TEXT_CHARS).replace(/\s+\S*$/, '') : p));
}

// ---------------------------------------------------------------- units and chunks

/** One semantic unit, before splitting. */
export interface ChunkUnit {
  title: string;
  url: string;
  anchor: string | null;
  product: string | null;
  kind: ChunkKind;
  faqId?: string;
  text: string;
}

export function unitsToChunks(units: readonly ChunkUnit[], labSlugs: ReadonlySet<string>): IndexChunk[] {
  const counters = new Map<string, number>();
  const chunks: IndexChunk[] = [];
  for (const unit of units) {
    for (const text of splitText(unit.text)) {
      const base = `${unit.url}#${unit.anchor ?? ''}`;
      const n = counters.get(base) ?? 0;
      counters.set(base, n + 1);
      const chunk: IndexChunk = {
        id: `${base}:${n}`,
        title: unit.title,
        url: unit.url,
        anchor: unit.anchor,
        product: unit.product,
        lab: unit.product !== null && labSlugs.has(unit.product),
        kind: unit.kind,
        text,
        tokens: wordCount(text),
      };
      if (unit.faqId !== undefined) chunk.faqId = unit.faqId;
      chunks.push(chunk);
    }
  }
  return chunks;
}

// ---------------------------------------------------------------- source shapes (loaded by the script)

export interface ProductSource {
  slug: string;
  name: string;
  oneLiner: string;
  headline: string;
  problem: string;
  steps: readonly { title: string; body: string }[];
  features: readonly { title: string; body: string }[];
  audience: string;
  trustPoints: readonly string[];
  faq?: readonly { q: string; a: string }[];
  lab?: { stage: string; summary: string };
  body: string;
}

export interface PageSectionSource {
  url: string;
  anchor: string;
  title: string;
  paragraphs: readonly string[];
  /** Set when the page is about one product; a Lab product makes its chunks Lab chunks. */
  product?: string | null;
}

export interface PlanSource {
  slug: string;
  productSlug: string;
  name: string;
  monthlyInr: number;
  tagline: string;
  features: readonly string[];
}

export interface CorePricingSource {
  slug: string;
  name: string;
  price: string;
  detail: string;
}

export interface ChunkSources {
  products: readonly ProductSource[];
  /** Product slugs for which `isLabProduct` is true. */
  labSlugs: ReadonlySet<string>;
  lineageGuide: readonly { id: string; title: string; body: string; label: string; code: string }[];
  installSnippets: Readonly<Record<string, { label: string; code: string }>>;
  gitqlQuickstart: string;
  llmsBody: string;
  /** Origin of links inside llmsBody, e.g. "https://www.usenoesis.dev". */
  siteUrl: string;
  corePricing: readonly CorePricingSource[];
  plans: readonly PlanSource[];
  pages: readonly PageSectionSource[];
  faqs: readonly FaqEntry[];
}

function productUnits(p: ProductSource): ChunkUnit[] {
  const url = `/products/${p.slug}`;
  const base = { url, product: p.slug, kind: 'product' as const };
  const units: ChunkUnit[] = [
    { ...base, title: p.name, anchor: 'problem', text: `${p.name}. ${p.oneLiner} ${p.headline} ${p.problem}` },
  ];
  for (const para of stripMarkdown(p.body).split('\n')) {
    if (para.trim()) units.push({ ...base, title: p.name, anchor: 'problem', text: `${p.name}. ${para}` });
  }
  for (const s of p.steps) {
    units.push({ ...base, title: `${p.name}: how it works`, anchor: 'how-it-works', text: `${p.name}. ${s.title}. ${s.body}` });
  }
  for (const f of p.features) {
    units.push({ ...base, title: `${p.name}: ${f.title}`, anchor: `feature-${anchorSlug(f.title)}`, text: `${p.name}. ${f.title}. ${f.body}` });
  }
  units.push({
    ...base,
    title: `${p.name}: who it is for`,
    anchor: 'audience-trust',
    text: `${p.name}. Who it is for: ${p.audience} ${p.trustPoints.map((t) => (/[.!?]$/.test(t) ? t : `${t}.`)).join(' ')}`,
  });
  for (const f of p.faq ?? []) {
    units.push({ ...base, title: `${p.name}: ${f.q}`, anchor: `faq-${anchorSlug(f.q)}`, text: `${p.name}. ${f.q} ${f.a}` });
  }
  if (p.lab) {
    units.push({ ...base, title: `${p.name}: Noesis Lab`, anchor: null, text: `${p.name} is in Noesis Lab (${p.lab.stage}). ${p.lab.summary}` });
  }
  return units;
}

function snippetUnit(id: string, s: { label: string; code: string }): ChunkUnit {
  const product = id.startsWith('lineage-') ? 'lineage' : id.startsWith('embed-') ? 'embed' : null;
  if (product === 'lineage') {
    return { title: `Lineage: ${s.label}`, url: '/products/lineage', anchor: 'get-started-install', product, kind: 'guide', text: `${s.label}\n${s.code}` };
  }
  return { title: `Embed: ${s.label}`, url: '/products/embed', anchor: null, product: 'embed', kind: 'guide', text: `${s.label}\n${s.code}` };
}

const LLMS_BULLET = /^- \[([^\]]+)\]\(([^)]+)\)(?::\s*(.*))?$/;

function llmsUnits(body: string, siteUrl: string): ChunkUnit[] {
  const units: ChunkUnit[] = [];
  const origin = siteUrl.replace(/\/$/, '');
  for (const line of body.split('\n')) {
    const m = LLMS_BULLET.exec(line.trim());
    if (!m) continue;
    const [, title, href, desc] = m;
    if (!title || !href || !desc || !href.startsWith(origin)) continue;
    const rest = href.slice(origin.length);
    const [path, frag] = rest.split('#');
    if (!path || !path.startsWith('/')) continue;
    const slug = /^\/products\/([a-z0-9-]+)$/.exec(path)?.[1] ?? null;
    units.push({ title, url: path, anchor: frag ? frag : null, product: slug, kind: 'llms', text: `${title}. ${desc}` });
  }
  return units;
}

export function planPriceText(p: PlanSource): string {
  return p.monthlyInr > 0 ? `₹${p.monthlyInr.toLocaleString('en-IN')} per month` : 'Free';
}

/** All chunks, in a stable order. */
export function buildChunks(src: ChunkSources): IndexChunk[] {
  const units: ChunkUnit[] = [];
  for (const f of src.faqs) {
    units.push({
      title: f.source.title,
      url: f.source.url,
      anchor: f.source.anchor,
      product: f.product,
      kind: 'faq',
      faqId: f.id,
      text: `${f.questions.join(' ')} ${f.answer}`,
    });
  }
  for (const p of src.products) units.push(...productUnits(p));
  for (const step of src.lineageGuide) {
    units.push({
      title: `Lineage: ${step.title.replace(/^\d+\.\s*/, '')}`,
      url: '/products/lineage',
      anchor: `get-started-${step.id}`,
      product: 'lineage',
      kind: 'guide',
      text: `${step.title}. ${step.body}\n${step.label}\n${step.code}`,
    });
  }
  for (const id of Object.keys(src.installSnippets).sort()) {
    const s = src.installSnippets[id];
    if (s) units.push(snippetUnit(id, s));
  }
  if (src.gitqlQuickstart.trim()) {
    units.push({
      title: 'GitQL: quickstart',
      url: '/products/gitql',
      anchor: 'quickstart',
      product: 'gitql',
      kind: 'guide',
      text: `GitQL quickstart commands.\n${src.gitqlQuickstart}`,
    });
  }
  for (const c of src.corePricing) {
    units.push({
      title: `${c.name} pricing`,
      url: '/pricing',
      anchor: `pricing-${anchorSlug(c.slug)}`,
      product: c.slug,
      kind: 'pricing',
      text: `${c.name} pricing: ${c.price}. ${c.detail}`,
    });
  }
  for (const p of src.plans) {
    units.push({
      title: `${p.name} plan`,
      url: '/pricing',
      anchor: `plan-${anchorSlug(p.slug)}`,
      product: p.productSlug,
      kind: 'pricing',
      text: `${p.name} plan: ${planPriceText(p)}. ${p.tagline} ${p.features.join('. ')}`,
    });
  }
  units.push(...llmsUnits(src.llmsBody, src.siteUrl));
  for (const s of src.pages) {
    units.push({ title: s.title, url: s.url, anchor: s.anchor, product: s.product ?? null, kind: 'page', text: s.paragraphs.join('\n') });
  }
  return unitsToChunks(units, src.labSlugs);
}

// ---------------------------------------------------------------- index

const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** The pinned model as recorded in content/assistant/model.lock.json. */
export interface ModelRef {
  id: string;
  revision: string;
  /** First 8 hex of the lock file's sha256: the `/assistant/<assetVersion>/` path segment. */
  assetVersion: string;
}

export const MODEL_DIMS = 384 as const;

export function modelInfoFor(ref: ModelRef): ModelInfo {
  return { id: ref.id, revision: ref.revision, dims: MODEL_DIMS, dtype: 'q8', pooling: 'mean', normalize: true, assetVersion: ref.assetVersion };
}

/** sha256 over the normalised chunks, chunker version, model id + revision and the embedding recipe ("none" without a model). */
export function computeSourceHash(chunks: readonly IndexChunk[], model: { id: string; revision: string } | null): string {
  const h = createHash('sha256');
  h.update(JSON.stringify({
    chunker: CHUNKER_VERSION,
    model: model ? `${model.id}@${model.revision}#${EMBED_RECIPE}` : 'none',
    chunks: chunks.map((c) => [c.id, c.kind, c.lab, c.faqId ?? null, c.product ?? null, norm(c.title), norm(c.text)]),
  }));
  return h.digest('hex');
}

/** One row per FAQ phrasing, in `faqs` order: the FAQ id and the phrasing that gets embedded. */
export function faqPhrasings(faqs: readonly FaqEntry[]): { faqIds: string[]; questions: string[] } {
  const faqIds: string[] = [];
  const questions: string[] = [];
  for (const f of faqs) {
    for (const q of f.questions) {
      faqIds.push(f.id);
      questions.push(q);
    }
  }
  return { faqIds, questions };
}

/** Index without vectors: BM25 only (model, vectors, scales and faqVectors are null). */
export function buildIndex(chunks: readonly IndexChunk[]): AssistantIndex {
  return {
    version: 1,
    chunker: CHUNKER_VERSION,
    sourceHash: computeSourceHash(chunks, null),
    model: null,
    chunks: [...chunks],
    vectors: null,
    scales: null,
    faqVectors: null,
  };
}

export function serializeIndex(index: AssistantIndex): string {
  return `${JSON.stringify(index)}\n`;
}

const b64Bytes = (b64: string): number => Buffer.from(b64, 'base64').length;

/**
 * True when `existingJson` no longer matches what the sources produce now. Needs no embedding model.
 * Without `model` the file must be the BM25-only index byte for byte. With `model` (the lock file's pin) the
 * chunks, source hash (which covers chunk text, chunker version, model id + revision and the embedding recipe),
 * model info and the shape of every vector block must match; the vector values themselves are not recomputed.
 */
export function isIndexStale(existingJson: string | null, src: ChunkSources, model: ModelRef | null = null): boolean {
  if (existingJson === null) return true;
  const chunks = buildChunks(src);
  if (model === null) return existingJson !== serializeIndex(buildIndex(chunks));

  let raw: Partial<Record<keyof AssistantIndex, unknown>> & { faqVectors?: { faqIds?: string[]; vectors?: string; scales?: number[] } | null };
  try {
    raw = JSON.parse(existingJson);
  } catch {
    return true;
  }
  if (!AssistantIndexSchema.safeParse(raw).success) return true;
  if (JSON.stringify(raw.chunks) !== JSON.stringify(chunks)) return true;
  if (raw.sourceHash !== computeSourceHash(chunks, model)) return true;
  if (JSON.stringify(raw.model) !== JSON.stringify(modelInfoFor(model))) return true;
  const vectors = raw.vectors;
  const scales = raw.scales;
  const fv = raw.faqVectors;
  if (typeof vectors !== 'string' || !Array.isArray(scales) || !fv || typeof fv.vectors !== 'string' || !fv.scales || !fv.faqIds) return true;
  if (b64Bytes(vectors) !== chunks.length * MODEL_DIMS || scales.length !== chunks.length) return true;
  const phrasings = faqPhrasings(src.faqs);
  if (JSON.stringify(fv.faqIds) !== JSON.stringify(phrasings.faqIds)) return true;
  return b64Bytes(fv.vectors) !== phrasings.faqIds.length * MODEL_DIMS || fv.scales.length !== phrasings.faqIds.length;
}
