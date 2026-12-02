#!/usr/bin/env node
// Size gate for @noesis/embed (docs/specs/embed-sdk.md section 6, "Size gate").
//
// Builds the SDK with ECharts forced external (NOESIS_EMBED_ECHARTS_EXTERNAL=1), then gzips each
// entry together with every chunk it statically imports (resolved from the import graph, never
// from hard-coded hashes) and fails when:
//   dist/index.js (web component) + its chunks  > 150 KB gzip
//   dist/react.js (React entry)   + its chunks  >  40 KB gzip
// ECharts is excluded by construction (external). The IIFE (dist/noesis-embed.global.js) bundles
// ECharts for script-tag use and is reported for information only, never gated.
//
// Uses node:zlib only. It builds ECharts-external into dist/, measures, then rebuilds normally so
// dist/ is left as a regular, working build.
//
// Usage:
//   node scripts/check-embed-size.mjs            build, measure, gate
//   node scripts/check-embed-size.mjs --no-build measure an existing dist (must be an external build)
//   node scripts/check-embed-size.mjs --dist <dir>   (implies --no-build)

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, constants as zc } from 'node:zlib';

export const KB = 1024;
export const LIMITS = { 'index.js': 150 * KB, 'react.js': 40 * KB };

const here = dirname(fileURLToPath(import.meta.url));
const SDK_DIR = resolve(here, '..', 'packages', 'embed-sdk');

/**
 * Relative specifiers statically imported or re-exported by minified or plain ESM code.
 * Dynamic `import("./x.js")` is deliberately ignored (lazy chunks are not part of first load);
 * they are reported separately by `lazyImportsOf`.
 */
export function staticImportsOf(code) {
  const out = new Set();
  const patterns = [
    /(?:^|[;}\s])import\s*["'](\.{1,2}\/[^"']+)["']/g, // import "./x.js"
    /(?:^|[;}\s])(?:import|export)\s*(?:[\w*${}\s,]*?)\s*from\s*["'](\.{1,2}\/[^"']+)["']/g, // import a from / export * from
  ];
  for (const re of patterns) for (const m of code.matchAll(re)) out.add(m[1]);
  return [...out];
}

export function lazyImportsOf(code) {
  const out = new Set();
  for (const m of code.matchAll(/\bimport\s*\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g)) out.add(m[1]);
  return [...out];
}

/** Entry file plus the transitive closure of its static relative imports, as absolute paths. */
export function closureOf(entryFile, readText = (f) => readFileSync(f, 'utf8')) {
  const seen = new Set();
  const stack = [resolve(entryFile)];
  while (stack.length > 0) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    let code = '';
    try {
      code = readText(file);
    } catch {
      // A missing file is reported by the caller (measure) as an unresolved import.
    }
    for (const spec of staticImportsOf(code)) stack.push(resolve(dirname(file), spec));
  }
  return [...seen];
}

export const gzipSize = (buf) => gzipSync(buf, { level: zc.Z_BEST_COMPRESSION }).length;

/** Gzip size of the concatenation of the files (what one request chain costs, sans HTTP framing). */
export function gzipOfFiles(files, readBuf = (f) => readFileSync(f)) {
  return gzipSize(Buffer.concat(files.map((f) => readBuf(f))));
}

const kb = (n) => `${(n / KB).toFixed(1)} KB`;

/** Pure measurement + verdict, used by the CLI and by scripts/check-embed-size.test.mjs. */
export function measure(distDir, limits = LIMITS, io = {}) {
  const readText = io.readText ?? ((f) => readFileSync(f, 'utf8'));
  const readBuf = io.readBuf ?? ((f) => readFileSync(f));
  const exists = io.exists ?? existsSync;
  const rows = [];
  for (const [entry, limit] of Object.entries(limits)) {
    const file = join(distDir, entry);
    if (!exists(file)) {
      rows.push({ entry, error: `missing ${file}` });
      continue;
    }
    const files = closureOf(file, readText);
    const missing = files.filter((f) => !exists(f));
    if (missing.length > 0) {
      rows.push({ entry, error: `unresolved import(s): ${missing.map((f) => f.split(/[\\/]/).pop()).join(', ')}` });
      continue;
    }
    const gz = gzipOfFiles(files, readBuf);
    const lazy = new Set();
    for (const f of files) for (const s of lazyImportsOf(readText(f))) lazy.add(resolve(dirname(f), s));
    rows.push({
      entry,
      files: files.map((f) => f.split(/[\\/]/).pop()),
      gzip: gz,
      limit,
      pass: gz <= limit,
      lazy: [...lazy].filter((f) => exists(f)).map((f) => ({ file: f.split(/[\\/]/).pop(), gzip: gzipOfFiles([f], readBuf) })),
    });
  }
  return { rows, pass: rows.every((r) => !r.error && r.pass) };
}

function build(external) {
  const env = { ...process.env };
  delete env.NOESIS_EMBED_ECHARTS_EXTERNAL;
  if (external) env.NOESIS_EMBED_ECHARTS_EXTERNAL = '1';
  const r = spawnSync('pnpm -F @noesis/embed build', { cwd: resolve(here, '..'), stdio: 'inherit', shell: true, env });
  if (r.status !== 0) {
    // Throw (not exit) so main's `finally` still restores a normal dist/.
    throw new Error(`build failed (exit ${r.status ?? 'unknown'})`);
  }
}

/** ECharts (lazy) chunk of the NORMAL build, for information: the largest lazy chunk of index.js. */
function echartsInfo(distDir) {
  const entry = join(distDir, 'index.js');
  if (!existsSync(entry)) return null;
  const sizes = [];
  for (const f of closureOf(entry)) {
    for (const s of lazyImportsOf(readFileSync(f, 'utf8'))) {
      const file = resolve(dirname(f), s);
      if (existsSync(file)) sizes.push({ file: basename(file), gzip: gzipOfFiles(closureOf(file)) });
    }
  }
  sizes.sort((x, y) => y.gzip - x.gzip);
  return sizes[0] ?? null;
}

function main(argv) {
  const di = argv.indexOf('--dist');
  const distDir = di >= 0 ? resolve(argv[di + 1] ?? '') : join(SDK_DIR, 'dist');
  const builds = di < 0 && !argv.includes('--no-build');
  let result;
  let info = null;
  if (builds) {
    // The size build is ECharts-external and would leave a broken IIFE in dist/, so measure it,
    // then rebuild normally (restores a correct dist/ and gives the ECharts chunk size).
    try {
      build(true);
      result = measure(distDir);
    } finally {
      build(false);
    }
    info = echartsInfo(distDir);
  } else {
    result = measure(distDir);
  }
  const { rows, pass } = result;
  console.log(`\n@noesis/embed size gate (gzip, ECharts external) in ${distDir}`);
  for (const r of rows) {
    if (r.error) {
      console.log(`  FAIL ${r.entry}: ${r.error}`);
      continue;
    }
    console.log(`  ${r.pass ? 'ok  ' : 'FAIL'} ${r.entry}: ${kb(r.gzip)} / ${kb(r.limit)}  (${r.files.join(', ')})`);
    for (const l of r.lazy) console.log(`       lazy chunk (not gated): ${l.file} ${kb(l.gzip)}`);
  }
  const iife = join(distDir, 'noesis-embed.global.js');
  if (existsSync(iife)) console.log(`  info IIFE noesis-embed.global.js: ${kb(gzipSize(readFileSync(iife)))} gzip (not gated)`);
  if (info) console.log(`  info ECharts lazy chunk (normal build): ${info.file} ${kb(info.gzip)} gzip (not gated)`);
  if (!pass) {
    console.error('\ncheck-embed-size: FAILED');
    process.exit(1);
  }
  console.log('\ncheck-embed-size: ok');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(`check-embed-size: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
