#!/usr/bin/env node
/**
 * Size budgets for "Ask Noesis" (docs/specs/site-assistant.md §7). Run after `NEXT_PUBLIC_ASSISTANT=1 next build`.
 *
 *   launcher module  <= 6 KB gzip      (the bundled module holding the launcher button, on every route)
 *   panel chunk      <= 35 KB gzip     (lazy; the chunk(s) holding the panel UI)
 *   index.json       <= 200 KB gzip
 *   model + runtime  target 35 MB (warning), hard cap 45 MB (failure)   public/assistant/<v>/
 *
 * Chunks are found in .next/static/chunks by a marker string that only that component contains. The launcher shares
 * its chunk with unrelated site code, so it is measured as the single bundled module that holds the marker (the
 * launcher and its nudge bubble, gzipped on their own); the panel chunk is lazy and measured whole. The worker chunk
 * and the first-load JS of `/` are reported for information (the worker loads only when the capability gate passes).
 * Exits 1 over a hard limit, 2 when the build output or model files are missing.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { assetDirFor, readLock } from './fetch-assistant-model.mjs';

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KB = 1024;
const MB = 1024 * 1024;
const LIMITS = { launcher: 6 * KB, panel: 35 * KB, index: 200 * KB, assetsTarget: 35 * MB, assetsHard: 45 * MB };

const gz = (buf) => gzipSync(buf, { level: 9 }).length;
const fmt = (n) => (n >= MB ? `${(n / MB).toFixed(1)} MB` : `${(n / KB).toFixed(1)} KB`);

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const failures = [];
const warnings = [];
const rows = [];
const check = (label, size, limit) => {
  const ok = size <= limit;
  rows.push(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${fmt(size)} (limit ${fmt(limit)})`);
  if (!ok) failures.push(label);
};

// ---- chunks
const chunkDir = join(site, '.next/static/chunks');
if (!existsSync(chunkDir)) {
  console.error('No build output at .next/static/chunks. Run: NEXT_PUBLIC_ASSISTANT=1 pnpm -F main-site build');
  process.exit(2);
}
const chunks = walk(chunkDir)
  .filter((f) => f.endsWith('.js'))
  .map((file) => ({ file, text: readFileSync(file, 'utf8') }));
const sizeOf = (marker) => {
  const hits = chunks.filter((c) => c.text.includes(marker));
  return { hits, gz: hits.reduce((n, c) => n + gz(Buffer.from(c.text)), 0), raw: hits.reduce((n, c) => n + c.text.length, 0) };
};
/** Splits a Turbopack chunk into its modules (`,<id>,<fn>`) and returns the one containing `marker`. */
const moduleWith = (text, marker) => {
  const starts = [...text.matchAll(/,(\d{4,6}),(?=\(?[a-z,]*\)?=>|function)/g)].map((m) => m.index);
  const at = text.indexOf(marker);
  let from = 0;
  let to = text.length;
  for (const i of starts) {
    if (i <= at) from = i;
    else {
      to = i;
      break;
    }
  }
  return text.slice(from, to);
};

const launcherChunk = chunks.find((c) => c.text.includes('Ask Noesis (automated assistant)'));
const panel = sizeOf('Close assistant');
if (!launcherChunk || panel.hits.length === 0) {
  console.error('Launcher or panel chunk not found: was the build made with NEXT_PUBLIC_ASSISTANT=1?');
  process.exit(2);
}
const launcherModule = Buffer.from(moduleWith(launcherChunk.text, 'Ask Noesis (automated assistant)'));
check(`launcher module gz (raw ${fmt(launcherModule.length)}; its chunk is ${fmt(gz(Buffer.from(launcherChunk.text)))} gz with shared site code)`, gz(launcherModule), LIMITS.launcher);
check(`panel chunk gz (${panel.hits.length} file, raw ${fmt(panel.raw)})`, panel.gz, LIMITS.panel);
const runtime = sizeOf('cdn.jsdelivr.net/npm/onnxruntime-web');
rows.push(`info transformers.js + ORT glue chunk gz: ${fmt(runtime.gz)} (raw ${fmt(runtime.raw)}, ${runtime.hits.length} file; dynamic import inside the worker)`);
const worker = sizeOf('model-timeout');
rows.push(`info worker chunk gz: ${fmt(worker.gz)} (raw ${fmt(worker.raw)}, ${worker.hits.length} file; loads only when the capability gate passes)`);

// First-load JS of the home page, from the prerendered HTML (information only).
const homeHtml = join(site, '.next/server/app/index.html');
if (existsSync(homeHtml)) {
  const srcs = [...new Set([...readFileSync(homeHtml, 'utf8').matchAll(/\/_next\/(static\/chunks\/[^"'\\]+\.js)/g)].map((m) => m[1]))];
  const total = srcs.reduce((n, src) => n + (existsSync(join(site, '.next', src)) ? gz(readFileSync(join(site, '.next', src))) : 0), 0);
  rows.push(`info first-load JS of / : ${fmt(total)} gz in ${srcs.length} chunks`);
}

// ---- index
const indexFile = join(site, 'public/assistant/index.json');
if (!existsSync(indexFile)) {
  console.error('public/assistant/index.json is missing');
  process.exit(2);
}
check('index.json gz', gz(readFileSync(indexFile)), LIMITS.index);

// ---- model + runtime
const { assetVersion } = readLock();
const assetDir = assetDirFor(assetVersion);
if (!existsSync(assetDir)) {
  console.error(`Model files missing at public/assistant/${assetVersion}. Run: pnpm -F main-site fetch:assistant`);
  process.exit(2);
}
const files = walk(assetDir);
const total = files.reduce((n, f) => n + statSync(f).size, 0);
const part = (sub) => walk(join(assetDir, sub)).reduce((n, f) => n + statSync(f).size, 0);
check(`model + runtime (models ${fmt(part('models'))}, ort ${fmt(part('ort'))})`, total, LIMITS.assetsHard);
if (total > LIMITS.assetsTarget) warnings.push(`model + runtime ${fmt(total)} is over the ${fmt(LIMITS.assetsTarget)} target (under the ${fmt(LIMITS.assetsHard)} hard cap)`);

console.log(rows.join('\n'));
for (const w of warnings) console.warn(`warn ${w}`);
if (failures.length) {
  console.error(`\nBudget exceeded: ${failures.join('; ')}`);
  process.exit(1);
}
console.log('\nassistant budgets ok');
