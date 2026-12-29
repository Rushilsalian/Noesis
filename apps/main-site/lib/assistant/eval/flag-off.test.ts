/**
 * Flag-off build check: a default build (NEXT_PUBLIC_ASSISTANT unset or 0) ships no launcher, panel, worker or
 * assistant asset URL. Inspects the current `.next` output, so it is meaningful only after a flag-OFF build:
 *   NEXT_PUBLIC_ASSISTANT=0 pnpm -F main-site build && ASSISTANT_EXPECT_FLAG_OFF=1 pnpm vitest run apps/main-site/lib/assistant/eval/flag-off.test.ts
 * Skipped unless ASSISTANT_EXPECT_FLAG_OFF=1 (CI and the e2e use a flag-ON build, where the widget must exist).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../../..');
const staticDir = join(root, '.next/static');
const htmlDir = join(root, '.next/server/app');
const MARKERS = /Ask Noesis|data-noesis-assistant|assistant\.worker|\/assistant\/index\.json/;

function walk(dir: string, ext: RegExp, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, ext, out);
    else if (ext.test(name)) out.push(p);
  }
  return out;
}

const built = existsSync(staticDir) && existsSync(join(htmlDir, 'index.html'));
const files = built ? [...walk(staticDir, /\.(js|css)$/), join(htmlDir, 'index.html'), join(htmlDir, 'products/lineage.html')] : [];
const withMarkers = files.filter((f) => existsSync(f) && MARKERS.test(readFileSync(f, 'utf8')));
const expectOff = process.env.ASSISTANT_EXPECT_FLAG_OFF === '1';
if (expectOff && !built) throw new Error('flag-off.test: no .next build output; build first');

describe.skipIf(!expectOff)('flag-off build ships no assistant', () => {
  it('has no launcher, worker or index.json reference in .next/static or the prerendered pages', () => {
    expect(withMarkers).toEqual([]);
  });
});
