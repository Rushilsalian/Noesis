// Bundles the extension with esbuild and copies the standalone viewer built by the CLI package.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const production = process.argv.includes('--production');
const viewerDir = resolve(root, '../lineage-cli/src/noesis_lineage/viewer');

mkdirSync(resolve(root, 'media'), { recursive: true });
const html = readFileSync(resolve(viewerDir, 'viewer.html'));
const expected = readFileSync(resolve(viewerDir, 'viewer.sha256'), 'utf8').trim().split(/\s+/)[0]?.toLowerCase();
const actual = createHash('sha256').update(html).digest('hex');
if (actual !== expected) {
  console.error('viewer.html does not match viewer.sha256; run the viewer sync first.');
  process.exit(1);
}
copyFileSync(resolve(viewerDir, 'viewer.html'), resolve(root, 'media/viewer.html'));
copyFileSync(resolve(viewerDir, 'viewer.sha256'), resolve(root, 'media/viewer.sha256'));

await build({
  entryPoints: [resolve(root, 'src/extension.ts')],
  outfile: resolve(root, 'dist/extension.js'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode'],
  minify: production,
  sourcemap: !production,
  legalComments: 'none',
  logLevel: 'info',
});

const kb = (statSync(resolve(root, 'dist/extension.js')).size / 1024).toFixed(1);
console.log(`dist/extension.js ${kb} KB (viewer ${(html.length / 1024 / 1024).toFixed(2)} MB)`);
