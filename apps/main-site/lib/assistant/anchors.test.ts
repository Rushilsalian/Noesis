/**
 * Anchor test (docs/specs/site-assistant.md sections 6 and 8): every SourceRef (FAQ sources, site-path
 * links in the install flows) and every `url#anchor` in public/assistant/index.json must exist as an
 * `id` in the prerendered HTML. Reads `next build` output, so it needs:
 *   NEXT_PUBLIC_ASSISTANT=1 pnpm -F main-site build
 * It skips (with a message) when the build output is missing. CI runs it after `pnpm build` with
 * ASSISTANT_ANCHORS_REQUIRED=1, which turns a missing build into a failure instead of a skip.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { faqEntries } from '../../content/assistant/faq';
import { installFlows } from '../../content/assistant/install-flows';
import { AssistantIndexSchema, type SourceRef } from './schemas';

const root = join(__dirname, '../..');
const appDir = join(root, '.next/server/app');
const indexFile = join(root, 'public/assistant/index.json');

const buildPresent = existsSync(join(appDir, 'index.html')) && existsSync(join(appDir, 'products/lineage.html'));
if (!buildPresent && process.env.ASSISTANT_ANCHORS_REQUIRED === '1') {
  throw new Error('anchors.test: no prerendered HTML in apps/main-site/.next/server/app; run `pnpm build` first');
}
if (!buildPresent) {
  console.warn(
    '[anchors] SKIPPED: no prerendered HTML under apps/main-site/.next/server/app. Run `NEXT_PUBLIC_ASSISTANT=1 pnpm -F main-site build` first.',
  );
}

function htmlFor(url: string): string | null {
  const rel = url === '/' ? 'index' : url.replace(/^\//, '').replace(/\/$/, '');
  const f = join(appDir, `${rel}.html`);
  return existsSync(f) ? readFileSync(f, 'utf8') : null;
}

const idCache = new Map<string, Set<string> | null>();
function idsFor(url: string): Set<string> | null {
  if (!idCache.has(url)) {
    const html = htmlFor(url);
    idCache.set(url, html === null ? null : new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1] as string)));
  }
  return idCache.get(url) ?? null;
}

interface Ref {
  from: string;
  url: string;
  anchor: string | null;
}

function collectRefs(): Ref[] {
  const refs: Ref[] = [];
  for (const f of faqEntries) refs.push({ from: `faq:${f.id}`, url: f.source.url, anchor: f.source.anchor });
  for (const flow of Object.values(installFlows)) {
    for (const node of Object.values(flow.nodes)) {
      const links: (SourceRef | { href: string })[] = [];
      if (node.kind === 'fix' && node.link) links.push(node.link);
      if (node.kind === 'done') links.push(...node.links);
      for (const l of links) if ('url' in l) refs.push({ from: `flow:${flow.product}/${node.id}`, url: l.url, anchor: l.anchor });
    }
  }
  if (existsSync(indexFile)) {
    const index = AssistantIndexSchema.parse(JSON.parse(readFileSync(indexFile, 'utf8')));
    for (const c of index.chunks) refs.push({ from: `chunk:${c.id}`, url: c.url, anchor: c.anchor });
  }
  return refs;
}

describe.skipIf(!buildPresent)('assistant anchors exist in the rendered HTML', () => {
  const refs = collectRefs();

  it('collects FAQ, install-flow and index references', () => {
    expect(refs.some((r) => r.from.startsWith('faq:'))).toBe(true);
    expect(refs.some((r) => r.from.startsWith('flow:'))).toBe(true);
    expect(refs.some((r) => r.from.startsWith('chunk:'))).toBe(true);
  });

  it('every referenced page is prerendered', () => {
    const missing = [...new Set(refs.map((r) => r.url))].filter((u) => idsFor(u) === null);
    expect(missing).toEqual([]);
  });

  it('every referenced anchor is an element id on its page', () => {
    const missing: string[] = [];
    for (const r of refs) {
      if (!r.anchor) continue;
      const ids = idsFor(r.url);
      if (ids && !ids.has(r.anchor)) missing.push(`${r.url}#${r.anchor} (${r.from})`);
    }
    expect([...new Set(missing)]).toEqual([]);
  });
});
