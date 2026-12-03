import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { METRICS, COMPLETION_COPY, BOUNDARY_ATTRIBUTION } from './metrics';

const BANNED = /\b(prices?|rates?|values?|market size)\b|₹\s*\/\s*sq\.?\s*ft|\bper sq/i;

const here = __dirname;
const mapDir = join(here, '..', '..', 'app', 'map');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === '__fixtures__') continue;
      out.push(...sourceFiles(p));
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/** String literals and JSX text: what a user can read. */
function userStrings(src: string): string[] {
  const code = stripComments(src);
  const out: string[] = [];
  for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
    // Template interpolations are code, not words a reader sees.
    out.push((m[1] ?? m[2] ?? m[3] ?? '').replace(/\$\{[^}]*\}/g, ''));
  }
  for (const m of code.matchAll(/>([^<>{}=;]*[A-Za-z][^<>{}=;]*)</g)) out.push(m[1] ?? '');
  return out;
}

describe('banned wording', () => {
  const files = [...sourceFiles(here), ...sourceFiles(mapDir)];

  it('scans the Atlas UI source', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('recognises the banned terms', () => {
    for (const bad of ['Average price', 'Rate per month', '₹/sq ft', 'Total value', 'Market size', 'rates']) {
      expect(BANNED.test(bad), bad).toBe(true);
    }
    for (const ok of ['Projects registered', 'Generate', 'Operate', 'Units launched', 'Pricing page']) {
      expect(BANNED.test(ok), ok).toBe(false);
    }
  });

  it.each(files.map((f) => [f.slice(join(here, '..', '..').length + 1), f] as const))('has no banned wording in %s', (_rel, file) => {
    const hits = userStrings(readFileSync(file, 'utf8')).filter((s) => BANNED.test(s));
    expect(hits).toEqual([]);
  });

  it('keeps metric labels and copy clean', () => {
    const all = [...METRICS.flatMap((m) => [m.label, m.help]), COMPLETION_COPY, BOUNDARY_ATTRIBUTION];
    expect(all.filter((s) => BANNED.test(s))).toEqual([]);
    expect(COMPLETION_COPY).toContain('as currently registered');
  });
});
