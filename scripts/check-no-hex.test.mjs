import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALLOWLIST,
  areaOf,
  checkSource,
  DEFAULT_TARGETS,
  isAllowlisted,
  isSkippedFile,
  summarise,
} from './check-no-hex.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const script = join(here, 'check-no-hex.mjs');

const rules = (file, src) => checkSource(file, src).map((f) => f.rule);

test('flags hex colours in TS and CSS', () => {
  assert.deepEqual(rules('a.tsx', `const c = '#4338ca';`), ['hex']);
  assert.deepEqual(rules('a.tsx', `style={{ color: '#FFF' }}`), ['hex']);
  assert.deepEqual(rules('a.css', `.x { color: #0b0f19aa; }`), ['hex']);
  assert.deepEqual(rules('a.ts', `const short = '#abcd';`), ['hex']);
});

test('ignores anchors, fragment references, ids and CSS id selectors', () => {
  assert.deepEqual(rules('a.tsx', `<a href="#add">Add</a>`), []);
  assert.deepEqual(rules('a.tsx', `<path fill="url(#a1)" />`), []);
  assert.deepEqual(rules('a.css', `#bad {`), []);
  assert.deepEqual(rules('a.css', `#fade, .x {`), []);
  assert.deepEqual(rules('a.css', `#fab:hover { outline: 0 }`), []);
  assert.deepEqual(rules('a.tsx', `const entity = '&#039;';`), []);
});

test('does not flag non-colour words or longer hashes', () => {
  assert.deepEqual(rules('a.ts', `const sha = '#abcdefabc1';`), []);
  assert.deepEqual(rules('a.ts', `const tag = '#main';`), []);
});

test('flags literal colour functions but not variable-based ones', () => {
  assert.deepEqual(rules('a.css', `.x { color: rgb(0 0 0 / 0.5); }`), ['raw-color']);
  assert.deepEqual(rules('a.ts', `const c = 'rgba(1,2,3,.4)';`), ['raw-color']);
  assert.deepEqual(rules('a.ts', `const c = 'hsl(120 50% 40%)';`), ['raw-color']);
  assert.deepEqual(rules('a.css', `.x { color: oklch(0.7 0.1 250); }`), ['raw-color']);
  assert.deepEqual(rules('a.css', `.x { color: rgb(var(--c)); }`), []);
  assert.deepEqual(rules('a.css', `.x { color: color-mix(in srgb, var(--a) 20%, transparent); }`), []);
});

test('flags Tailwind default-palette classes, with variants and opacity', () => {
  assert.deepEqual(rules('a.tsx', `className="bg-white text-slate-500"`), ['palette-class', 'palette-class']);
  assert.deepEqual(rules('a.tsx', `className="dark:hover:bg-indigo-950/40"`), ['palette-class']);
  assert.deepEqual(rules('a.tsx', `className="border-l-sky-500"`), ['palette-class']);
  assert.deepEqual(rules('a.tsx', `className="bg-card text-muted-foreground border-border ring-ring"`), []);
  assert.deepEqual(rules('a.tsx', `className="xy-bg-white-ish"`), []);
});

test('inline escape on the line or the line above needs a reason', () => {
  assert.deepEqual(rules('a.ts', `const c = '#fff'; // no-hex: allow -- sample`), []);
  assert.deepEqual(rules('a.ts', `// no-hex: allow -- customer override sample\nconst c = '#fff';`), []);
  assert.deepEqual(rules('a.ts', `const c = '#fff'; // no-hex: allow --`), ['hex']);
  assert.deepEqual(rules('a.ts', `// no-hex: allow -- x\n\nconst c = '#fff';`), ['hex']);
});

test('reports file and 1-based line', () => {
  const [f] = checkSource('apps/web/x.tsx', `a\nb\nconst c = '#123456';`);
  assert.equal(f.file, 'apps/web/x.tsx');
  assert.equal(f.line, 3);
  assert.match(f.message, /#123456/);
});

test('allow-list entries have reasons and match exactly', () => {
  for (const a of ALLOWLIST) assert.ok(a.reason.length > 10, a.path);
  assert.ok(isAllowlisted('packages/ui/src/tokens/tokens.ts'));
  assert.ok(isAllowlisted('packages/ui/src/styles/tokens.css'));
  assert.ok(isAllowlisted('packages/embed-sdk/src/core/styles.ts'));
  assert.ok(isAllowlisted('examples/nextjs-host/app/brand.css'));
  assert.ok(!isAllowlisted('packages/ui/src/styles/theme.css'));
  assert.ok(!isAllowlisted('packages/embed-sdk/src/core/theme.ts'));
});

test('skips tests, specs, e2e, declarations, generated and vendored paths', () => {
  for (const p of [
    'apps/web/x.test.ts',
    'apps/web/x.spec.tsx',
    'apps/web/e2e/console.e2e.ts',
    'apps/web/next-env.d.ts',
    'apps/web/.next/static/a.css',
    'apps/web/node_modules/x/a.js',
    'packages/charts/src/__snapshots__/a.ts',
    'scripts/__fixtures__/a.ts',
    'tools/lineage-cli/src/noesis_lineage/viewer/viewer.html',
    'apps/web/public/logo.svg',
    'packages/embed-sdk/dist/index.js',
  ]) {
    assert.ok(isSkippedFile(p), p);
  }
  assert.ok(!isSkippedFile('apps/web/app/page.tsx'));
  assert.ok(!isSkippedFile('apps/web/app/globals.css'));
});

test('summarises findings per area', () => {
  assert.equal(areaOf('apps/web/app/page.tsx'), 'apps/web');
  const s = summarise([
    { file: 'apps/web/a.tsx', rule: 'hex' },
    { file: 'apps/web/b.tsx', rule: 'palette-class' },
    { file: 'apps/atlas/c.ts', rule: 'raw-color' },
  ]);
  assert.deepEqual(s['apps/web'], { total: 2, hex: 1, 'raw-color': 0, 'palette-class': 1 });
  assert.equal(s['apps/atlas'].total, 1);
});

test('default targets exist', () => {
  for (const t of DEFAULT_TARGETS) assert.ok(existsSync(join(root, t)), t);
});

test('--report exits 0 and prints a summary; token files are clean', () => {
  const r = spawnSync(process.execPath, [script, '--report'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /check-no-hex: \d+ finding\(s\)/);
  assert.doesNotMatch(r.stdout, /^packages\/ui\/src\/(tokens|styles\/tokens\.css)/m);
  const ui = spawnSync(process.execPath, [script, 'packages/ui/src'], { cwd: root, encoding: 'utf8' });
  assert.equal(ui.status, 0, ui.stdout);
});
