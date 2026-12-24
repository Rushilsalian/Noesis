#!/usr/bin/env node
// Noesis "no hard-coded colour" check (docs/specs/ui-redesign.md section 7).
// Every colour comes from @noesis/ui tokens (CSS variables / Tailwind token classes). Literal
// colours and Tailwind default-palette classes outside the token files are reported.
//
// Usage: node scripts/check-no-hex.mjs [--report] [file-or-dir ...]
// Default scope: apps, examples, packages/{ui,charts,lineage-viewer,embed-sdk}/src.
// Output: `file:line: rule: message`. Exit 1 when any finding is reported, unless --report
// (prints the same findings plus per-area counts and exits 0; used by CI until the final gate).
//
// Rules
//   hex            #rgb, #rgba, #rrggbb, #rrggbbaa (not href="#x", url(#x), id="x" or CSS id selectors).
//   raw-color      rgb()/rgba()/hsl()/hsla()/oklch()/lab() with a numeric first argument
//                  (rgb(var(--x)) is fine).
//   palette-class  Tailwind default-palette utilities such as bg-white or text-slate-500 (the
//                  palette is reset in @noesis/ui, so these no longer generate CSS).
//
// Exceptions: `no-hex: allow -- <reason>` on the line or the line above, or an ALLOWLIST entry.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

export const DEFAULT_TARGETS = [
  'apps',
  'examples',
  'packages/ui/src',
  'packages/charts/src',
  'packages/lineage-viewer/src',
  'packages/embed-sdk/src',
];

export const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.html']);

const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  'dist',
  '__fixtures__',
  '__snapshots__',
  '.turbo',
  'coverage',
  'test-results',
  'playwright-report',
]);

/** Reviewed exceptions: repo-relative path (or directory prefix ending in "/") and the reason. */
export const ALLOWLIST = [
  { path: 'packages/ui/src/tokens/', reason: 'token source of truth (tokens.ts) and its colour maths' },
  { path: 'packages/ui/src/styles/tokens.css', reason: 'generated from tokens.ts by scripts/gen-ui-tokens.mjs' },
  { path: 'packages/ui/src/styles/marketing-tokens.css', reason: 'generated from marketing.ts by scripts/gen-ui-tokens.mjs' },
  { path: 'packages/embed-sdk/src/core/styles.ts', reason: 'SDK neutral defaults, equality-tested against @noesis/ui/tokens' },
  { path: 'examples/nextjs-host/app/brand.css', reason: 'fictional customer brand demonstrating --noesis-* overrides' },
];

const toPosix = (p) => p.split(sep).join('/');

export function isAllowlisted(relPath) {
  const p = toPosix(relPath);
  return ALLOWLIST.some((a) => (a.path.endsWith('/') ? p.startsWith(a.path) : p === a.path));
}

export function isSkippedFile(relPath) {
  const p = toPosix(relPath);
  const name = p.split('/').pop() ?? '';
  if (!EXTENSIONS.has(extname(name))) return true;
  if (/\.(test|spec)\.[^.]+$/.test(name) || name.endsWith('.e2e.ts') || name.endsWith('.d.ts')) return true;
  if (p.startsWith('tools/') && name === 'viewer.html') return true;
  return p.split('/').some((seg) => SKIP_DIRS.has(seg));
}

const HEX = /(?<![\w&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const RAW = /(?<![\w-])(?:rgba?|hsla?|oklch|lab)\(\s*[-+]?[\d.]/gi;
const PALETTE_UTIL =
  'bg|text|border(?:-[trblxy])?|ring|ring-offset|fill|stroke|outline|divide|from|via|to|decoration|caret|accent|shadow|placeholder';
const PALETTE_NAMES =
  'white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const PALETTE = new RegExp(
  `(?<![\\w-])(?:[\\w-]+:)*(?:${PALETTE_UTIL})-(?:${PALETTE_NAMES})(?:-\\d{2,3})?(?:\\/\\d+)?(?![\\w-])`,
  'g',
);
const ESCAPE = /no-hex:\s*allow\s*--\s*\S/;

/** `#abc` that is an anchor, a fragment reference or an id, not a colour. */
function isReference(line, index) {
  const before = line.slice(Math.max(0, index - 8), index);
  return /(?:href=["']|url\(|id=["']|xlink:href=["'])$/.test(before);
}

/** In CSS, `#abc {` / `#abc,` / `#abc:hover` before any declaration is an id selector. */
function isCssSelector(line, index) {
  const before = line.slice(0, index);
  if (before.includes(':') || before.includes('{')) return false;
  return /[{,]\s*$/.test(line) || /^#[\w-]+[\s.:[>+~,{]/.test(line.slice(index));
}

/** Findings for one file's text. `file` is used for the extension and in the output. */
export function checkSource(file, text) {
  const css = extname(file) === '.css';
  const lines = text.split(/\r?\n/);
  const findings = [];
  lines.forEach((line, i) => {
    if (ESCAPE.test(line) || (i > 0 && ESCAPE.test(lines[i - 1]))) return;
    const push = (rule, match, message) =>
      findings.push({ file, line: i + 1, rule, match, message: `${message}: ${match}` });
    for (const m of line.matchAll(HEX)) {
      if (isReference(line, m.index)) continue;
      if (css && isCssSelector(line, m.index)) continue;
      push('hex', m[0], 'hard-coded colour; use a token (CSS variable or token class)');
    }
    for (const m of line.matchAll(RAW)) {
      push('raw-color', m[0].trim(), 'literal colour function; use a token');
    }
    for (const m of line.matchAll(PALETTE)) {
      push('palette-class', m[0], 'Tailwind default-palette class; use a token class');
    }
  });
  return findings;
}

function listFiles(target) {
  const abs = resolve(root, target);
  if (!existsSync(abs)) return [];
  if (statSync(abs).isFile()) return [abs];
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (SKIP_DIRS.has(name)) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(p);
    }
  };
  walk(abs);
  return out;
}

/** Findings for files/directories (repo-relative or absolute). */
export function checkPaths(targets = DEFAULT_TARGETS) {
  const findings = [];
  for (const t of targets) {
    for (const abs of listFiles(t)) {
      const rel = toPosix(relative(root, abs));
      if (isSkippedFile(rel) || isAllowlisted(rel)) continue;
      findings.push(...checkSource(rel, readFileSync(abs, 'utf8')));
    }
  }
  return findings;
}

/** Area used for the summary: apps/<name>, examples/<name> or packages/<name>. */
export function areaOf(relPath) {
  const parts = toPosix(relPath).split('/');
  return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0];
}

export function summarise(findings) {
  const byArea = {};
  for (const f of findings) {
    const a = areaOf(f.file);
    byArea[a] ??= { total: 0, hex: 0, 'raw-color': 0, 'palette-class': 0 };
    byArea[a].total += 1;
    byArea[a][f.rule] += 1;
  }
  return byArea;
}

function main(argv) {
  const report = argv.includes('--report');
  const targets = argv.filter((a) => !a.startsWith('--'));
  const findings = checkPaths(targets.length > 0 ? targets : DEFAULT_TARGETS);
  for (const f of findings) console.log(`${f.file}:${f.line}: ${f.rule}: ${f.message}`);
  const byArea = summarise(findings);
  console.log(`\ncheck-no-hex: ${findings.length} finding(s)`);
  for (const [area, c] of Object.entries(byArea).sort()) {
    console.log(`  ${area}: ${c.total} (hex ${c.hex}, raw-color ${c['raw-color']}, palette-class ${c['palette-class']})`);
  }
  if (findings.length > 0 && !report) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}
