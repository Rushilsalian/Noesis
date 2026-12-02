import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { closureOf, gzipSize, lazyImportsOf, measure, staticImportsOf } from './check-embed-size.mjs';

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'noesis-size-'));
  mkdirSync(dir, { recursive: true });
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  return dir;
}

test('static imports: minified forms, re-exports, side-effect imports; not dynamic imports or bare specifiers', () => {
  const code = `import {a,b}from'./chunk-AAA.js';import*as o from"./chunk-BBB.js";import"./chunk-CCC.js";export*from'./chunk-DDD.js';export{x}from"./chunk-EEE.js";import {r}from'react';var l=()=>import('./Lazy-ZZZ.js');`;
  assert.deepEqual(staticImportsOf(code).sort(), ['./chunk-AAA.js', './chunk-BBB.js', './chunk-CCC.js', './chunk-DDD.js', './chunk-EEE.js']);
  assert.deepEqual(lazyImportsOf(code), ['./Lazy-ZZZ.js']);
});

test('closure follows chunks transitively without hard-coded names and survives cycles', () => {
  const dir = fixture({
    'index.js': `import{a}from'./chunk-1.js';import('./lazy.js');`,
    'chunk-1.js': `import{b}from'./chunk-2.js';`,
    'chunk-2.js': `import{a}from'./chunk-1.js';export const b=1;`,
    'lazy.js': `export const l=1;`,
    'unrelated.js': 'x',
  });
  try {
    const names = closureOf(join(dir, 'index.js')).map((f) => basename(f)).sort();
    assert.deepEqual(names, ['chunk-1.js', 'chunk-2.js', 'index.js']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('passes under the limit, fails over it, and counts the chunks and not the lazy files', () => {
  const noise = randomBytes(50 * 1024).toString('base64'); // incompressible: ~66 KB gzip
  const dir = fixture({
    'index.js': `import{a}from'./chunk-1.js';import('./lazy.js');`,
    'chunk-1.js': noise,
    'lazy.js': randomBytes(400 * 1024).toString('base64'),
    'react.js': `import{a}from'./chunk-1.js';`,
  });
  try {
    const limits = { 'index.js': 100 * 1024, 'react.js': 40 * 1024 };
    const r = measure(dir, limits);
    const idx = r.rows.find((x) => x.entry === 'index.js');
    const react = r.rows.find((x) => x.entry === 'react.js');
    assert.equal(idx.pass, true);
    assert.ok(idx.gzip > 40 * 1024 && idx.gzip < 100 * 1024, `gzip ${idx.gzip}`);
    assert.equal(react.pass, false, 'react.js shares the 50 KB chunk, over its 40 KB limit');
    assert.equal(r.pass, false);
    assert.deepEqual(idx.files.sort(), ['chunk-1.js', 'index.js']);
    assert.equal(idx.lazy.length, 1);
    assert.equal(measure(dir, { 'index.js': 10 }).pass, false);
    assert.equal(gzipSize(Buffer.from('a'.repeat(1000))) < 100, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a missing entry or a missing chunk fails (never a silent pass)', () => {
  const dir = fixture({ 'index.js': `import{a}from'./chunk-gone.js';` });
  try {
    const r = measure(dir, { 'index.js': 1e9, 'react.js': 1e9 });
    assert.equal(r.pass, false);
    assert.match(r.rows[0].error, /unresolved import/);
    assert.match(r.rows[1].error, /missing/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero over the limit and zero under it (--dist, no build)', () => {
  const dir = fixture({ 'index.js': 'x', 'react.js': 'y' });
  const big = fixture({ 'index.js': randomBytes(300 * 1024).toString('base64'), 'react.js': 'y' });
  try {
    const run = (d) => spawnSync(process.execPath, [fileURLToPath(new URL('./check-embed-size.mjs', import.meta.url)), '--dist', d], { encoding: 'utf8' });
    assert.equal(run(dir).status, 0);
    assert.equal(run(big).status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(big, { recursive: true, force: true });
  }
});
