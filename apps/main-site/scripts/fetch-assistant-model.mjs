#!/usr/bin/env node
/**
 * Fetches the self-hosted model and ONNX runtime files for "Ask Noesis" (docs/specs/site-assistant.md §6).
 *
 *   models: pinned Hugging Face revision (a commit sha) of the model in content/assistant/model.lock.json
 *   ort:    only the WASM runtime files the pinned onnxruntime-web loads, copied from node_modules
 *
 * Everything lands in public/assistant/<v>/{models,ort}/ where <v> is the first 8 hex of the lock file's
 * sha256. Every file is verified against the lock (path -> sha256); a mismatch fails the run and the bad bytes are never written.
 * Idempotent: files already present and verified are skipped. Other <v> directories are removed.
 * The requests to Hugging Face carry no token, no cookie and no custom headers.
 *
 * Usage (from apps/main-site):
 *   node scripts/fetch-assistant-model.mjs            fetch what is missing, verify everything
 *   node scripts/fetch-assistant-model.mjs --verify   verify only; never touches the network
 *   node scripts/fetch-assistant-model.mjs --if-enabled   prebuild: skip unless NEXT_PUBLIC_ASSISTANT=1
 *   node scripts/fetch-assistant-model.mjs --update-lock   maintainers: re-download and rewrite the hashes
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const site = resolve(here, '..');
export const lockFile = join(site, 'content/assistant/model.lock.json');
export const assistantPublicDir = join(site, 'public/assistant');

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Reads the lock and derives the asset version (first 8 hex of the lock file's own sha256). */
export function readLock() {
  const bytes = readFileSync(lockFile);
  const lock = JSON.parse(bytes.toString('utf8'));
  return { lock, assetVersion: sha256(bytes).slice(0, 8) };
}

export const assetDirFor = (assetVersion) => join(assistantPublicDir, assetVersion);

/** Directory of the ORT WASM files the pinned runtime ships (resolved from the transformers package). */
function ortDistDir() {
  const requireFromSite = createRequire(join(site, 'package.json'));
  const transformersEntry = requireFromSite.resolve('@huggingface/transformers');
  const requireFromTransformers = createRequire(transformersEntry);
  return dirname(requireFromTransformers.resolve('onnxruntime-web/wasm'));
}

function ortVersion() {
  const requireFromSite = createRequire(join(site, 'package.json'));
  const requireFromTransformers = createRequire(requireFromSite.resolve('@huggingface/transformers'));
  const dist = dirname(requireFromTransformers.resolve('onnxruntime-web/wasm'));
  return JSON.parse(readFileSync(join(dist, '..', 'package.json'), 'utf8')).version;
}

/** Per-file limit so a Hugging Face outage fails the build instead of hanging it. */
const DOWNLOAD_TIMEOUT_MS = 120_000;

async function download(url) {
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`download failed (${res.status}) for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Where the bytes of a lock entry come from: a Hugging Face URL (models/) or node_modules (ort/). */
function sourceOf(lock, relPath, ortDir) {
  if (relPath.split('/').some((seg) => seg === '..' || seg === '.' || seg === '') || relPath.includes('\\')) {
    throw new Error(`lock entry ${relPath} is not a plain relative path`);
  }
  if (relPath.startsWith('models/')) {
    const prefix = `models/${lock.model.id}/`;
    if (!relPath.startsWith(prefix)) throw new Error(`lock entry ${relPath} is outside models/${lock.model.id}/`);
    const file = relPath.slice(prefix.length);
    return { kind: 'url', url: `https://huggingface.co/${lock.model.id}/resolve/${lock.model.revision}/${file}` };
  }
  if (relPath.startsWith('ort/')) return { kind: 'copy', path: join(ortDir, relPath.slice('ort/'.length)) };
  throw new Error(`unexpected lock entry: ${relPath}`);
}

function removeStaleVersions(keep) {
  if (!existsSync(assistantPublicDir)) return;
  for (const name of readdirSync(assistantPublicDir)) {
    if (/^[a-f0-9]{8}$/.test(name) && name !== keep) rmSync(join(assistantPublicDir, name), { recursive: true, force: true });
  }
}

/** Verifies every lock file is present with the locked hash. Returns the problems found. */
export function verifyAssets() {
  const { lock, assetVersion } = readLock();
  const dir = assetDirFor(assetVersion);
  const problems = [];
  for (const [rel, want] of Object.entries(lock.files)) {
    const file = join(dir, rel);
    if (!existsSync(file)) problems.push(`missing ${rel}`);
    else if (sha256(readFileSync(file)) !== want) problems.push(`hash mismatch ${rel}`);
  }
  return { assetVersion, dir, problems };
}

async function fetchAll() {
  const { lock, assetVersion } = readLock();
  const dir = assetDirFor(assetVersion);
  if (!/^[a-f0-9]{40}$/.test(lock.model.revision)) throw new Error('model.lock.json: revision must be a 40-hex commit sha');
  const ortDir = ortDistDir();
  const installed = ortVersion();
  if (installed !== lock.runtime.version) {
    throw new Error(`onnxruntime-web ${installed} is installed but the lock pins ${lock.runtime.version}; run with --update-lock after reviewing the upgrade`);
  }
  let fetched = 0;
  let skipped = 0;
  for (const [rel, want] of Object.entries(lock.files)) {
    const dest = join(dir, rel);
    if (existsSync(dest) && sha256(readFileSync(dest)) === want) {
      skipped += 1;
      continue;
    }
    const src = sourceOf(lock, rel, ortDir);
    const bytes = src.kind === 'url' ? await download(src.url) : readFileSync(src.path);
    const got = sha256(bytes);
    if (got !== want) throw new Error(`hash mismatch for ${rel}: expected ${want}, got ${got}`);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, bytes);
    fetched += 1;
  }
  removeStaleVersions(assetVersion);
  console.log(`assistant assets ${assetVersion}: ${fetched} fetched, ${skipped} already verified`);
}

async function updateLock() {
  const { lock } = readLock();
  const ortDir = ortDistDir();
  const files = {};
  for (const rel of Object.keys(lock.files)) {
    const src = sourceOf(lock, rel, ortDir);
    const bytes = src.kind === 'url' ? await download(src.url) : readFileSync(src.path);
    files[rel] = sha256(bytes);
  }
  lock.runtime.version = ortVersion();
  lock.files = files;
  writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
  console.log('model.lock.json updated; assets now need re-fetching (run without flags)');
}

async function main() {
  if (process.argv.includes('--if-enabled') && process.env.NEXT_PUBLIC_ASSISTANT !== '1') {
    console.log('assistant assets: skipped (NEXT_PUBLIC_ASSISTANT is not 1)');
    return;
  }
  if (process.argv.includes('--update-lock')) return updateLock();
  if (process.argv.includes('--verify')) {
    const { assetVersion, problems } = verifyAssets();
    if (problems.length) {
      console.error(`assistant assets ${assetVersion} are not ready:\n  ${problems.join('\n  ')}\nRun: pnpm -F main-site fetch:assistant`);
      process.exit(1);
    }
    console.log(`assistant assets ${assetVersion} verified`);
    return;
  }
  try {
    await fetchAll();
  } catch (err) {
    console.error(`fetch-assistant-model failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    process.exit(1);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await main();
}
