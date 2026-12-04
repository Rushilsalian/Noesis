import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTokens, renderTokensCss, TOKENS_CSS } from './gen-ui-tokens.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'gen-ui-tokens.mjs');
const tokens = await loadTokens();
const css = renderTokensCss(tokens);

test('committed tokens.css matches tokens.ts', () => {
  assert.equal(readFileSync(TOKENS_CSS, 'utf8').replace(/\r\n/g, '\n'), css);
});

test('--check exits 0 when up to date', () => {
  const r = spawnSync(process.execPath, [script, '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('emits light root, OS-dark (unless .light) and class-dark blocks in that order', () => {
  const iRoot = css.indexOf(':root {');
  const iMedia = css.indexOf('@media (prefers-color-scheme: dark)');
  const iNotLight = css.indexOf(':root:not(.light) {');
  const iClass = css.indexOf(':root.dark,\n.dark {');
  assert.ok(iRoot >= 0 && iMedia > iRoot && iNotLight > iMedia && iClass > iNotLight);
});

test('every colour token is declared in light and both dark blocks', () => {
  for (const name of Object.keys(tokens.lightColors)) {
    const n = css.split(`--${name}: `).length - 1;
    assert.equal(n, 3, `--${name} declared ${n} times`);
  }
  assert.match(css, /--background: #F6F7F9;/);
  assert.match(css, /--background: #0A0D12;/);
});

test('emits data-viz, type, shape and motion tokens', () => {
  for (let i = 1; i <= 8; i++) assert.match(css, new RegExp(`--chart-${i}: #`));
  for (let i = 1; i <= 7; i++) {
    assert.match(css, new RegExp(`--seq-${i}: #`));
    assert.match(css, new RegExp(`--div-${i}: #`));
  }
  assert.match(css, /--text-body: 0\.9375rem;/);
  assert.match(css, /--text-display: 3\.5rem;/);
  assert.match(css, /--radius-md: 4px;/);
  assert.match(css, /--duration-base: 160ms;/);
  assert.match(css, /--ease-standard: cubic-bezier\(0\.2, 0, 0, 1\);/);
  assert.match(css, /--shadow-lg: /);
  assert.match(css, /--font-sans: var\(--font-plex-sans, "IBM Plex Sans"\)/);
});

test('renderer is pure and deterministic', () => {
  assert.equal(renderTokensCss(tokens), css);
  const changed = renderTokensCss({ ...tokens, radius: { ...tokens.radius, md: 5 } });
  assert.match(changed, /--radius-md: 5px;/);
});
