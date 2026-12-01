#!/usr/bin/env node
// Copies the standalone lineage viewer into the Python CLI package and records its SHA-256.
//   pnpm -F @noesis/lineage-viewer build:standalone && node scripts/sync-lineage-viewer.mjs
// With --check nothing is written; exits 1 if the committed copy or hash differs from the build
// (used by CI to detect a stale viewer).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'packages', 'lineage-viewer', 'dist', 'viewer.html');
const targetDir = join(root, 'tools', 'lineage-cli', 'src', 'noesis_lineage', 'viewer');
const targetHtml = join(targetDir, 'viewer.html');
const targetHash = join(targetDir, 'viewer.sha256');
const check = process.argv.includes('--check');

if (!existsSync(source)) {
  console.error(`Missing ${source}. Run: pnpm -F @noesis/lineage-viewer build:standalone`);
  process.exit(1);
}

const html = readFileSync(source);
const sha256 = createHash('sha256').update(html).digest('hex');
// Format: lower-case hex digest followed by a newline (hash of the exact bytes of viewer.html).
const hashFile = `${sha256}\n`;

if (check) {
  const same =
    existsSync(targetHtml) &&
    existsSync(targetHash) &&
    readFileSync(targetHtml).equals(html) &&
    readFileSync(targetHash, 'utf8') === hashFile;
  if (!same) {
    console.error('lineage viewer is out of date. Run build:standalone and scripts/sync-lineage-viewer.mjs.');
    process.exit(1);
  }
  console.log(`lineage viewer is up to date (${sha256})`);
} else {
  mkdirSync(targetDir, { recursive: true });
  writeFileSync(targetHtml, html);
  writeFileSync(targetHash, hashFile);
  console.log(`Wrote ${targetHtml} (${html.length} bytes)`);
  console.log(`sha256 ${sha256}`);
}
