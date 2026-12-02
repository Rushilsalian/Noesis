import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLOWLIST, checkPaths, checkSource, DEFAULT_TARGETS } from './check-no-string-sql.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const passDir = join(here, '__fixtures__', 'no-string-sql', 'pass');
const failDir = join(here, '__fixtures__', 'no-string-sql', 'fail');
const script = join(here, 'check-no-string-sql.mjs');

const scan = (file) => checkSource(file, readFileSync(file, 'utf8'));
const rules = (src) => [...new Set(checkSource('x/y.ts', src).map((f) => f.rule))];

for (const name of readdirSync(passDir)) {
  test(`pass/${name} has no findings`, () => {
    assert.deepEqual(scan(join(passDir, name)), []);
  });
}

// fixture -> rule that must be reported
const expected = {
  'sql_raw.ts': 'raw-api',
  'sql_lit.ts': 'raw-api',
  'unsafe_call.ts': 'raw-api',
  'query_template.ts': 'dynamic-argument',
  'query_template_only_variable.ts': 'dynamic-argument',
  'query_concat.ts': 'dynamic-argument',
  'request_query_concat.ts': 'dynamic-argument',
  'batch_template.ts': 'dynamic-argument',
  'execute_object_text.ts': 'dynamic-argument',
  'query_concat_method.ts': 'dynamic-argument',
  'query_join.ts': 'dynamic-argument',
  'built_then_passed.ts': 'sql-interpolation',
  'concat_then_passed.ts': 'sql-interpolation',
  'ddl_interpolation.ts': 'sql-interpolation',
  'insert_interpolation.ts': 'sql-interpolation',
  'where_property_interpolation.ts': 'sql-interpolation',
  'optional_chain_query.ts': 'dynamic-argument',
  'concat_with_template_operand.ts': 'sql-interpolation',
  'client_interp_object.ts': 'client-interpolation',
  'client_interp_args.ts': 'client-interpolation',
};

for (const name of readdirSync(failDir)) {
  test(`fail/${name} is reported`, () => {
    const rule = expected[name];
    assert.ok(rule, `fixture ${name} has no expectation in this test`);
    const found = scan(join(failDir, name));
    assert.ok(found.length > 0, 'expected at least one finding');
    assert.ok(
      found.some((f) => f.rule === rule),
      `expected rule ${rule}, got ${found.map((f) => f.rule).join(',')}`,
    );
    assert.ok(found.every((f) => Number.isInteger(f.line) && f.line > 0));
  });
}

test('every expectation has a fixture', () => {
  assert.deepEqual(Object.keys(expected).sort(), readdirSync(failDir).sort());
});

test('inline allow needs a reason', () => {
  const body = 'declare const c: any; declare const t: string;\n';
  assert.deepEqual(rules(`${body}// no-string-sql: allow -- reviewed\nc.query(\`select 1 from \${t}\`);`), []);
  assert.deepEqual(rules(`${body}// no-string-sql: allow\nc.query(\`select 1 from \${t}\`);`).length > 0, true);
  assert.deepEqual(rules(`${body}// no-string-sql: allow --\nc.query(\`select 1 from \${t}\`);`).length > 0, true);
});

test('comments and strings that merely mention the patterns do not trip', () => {
  assert.deepEqual(rules('// sql.raw(x) and .unsafe(y) are forbidden\nexport const a = "sql.raw";'), []);
});

test('tagged sql templates and static interpolations are fine; variable ones are not', () => {
  assert.deepEqual(rules('declare const sql: any, v: string; export const a = sql`select ${v}`;'), []);
  assert.deepEqual(rules('const N = 5; export const a = `select a from t limit ${N + 1}`;'), []);
  assert.deepEqual(rules('declare const n: number; export const a = `select a from t limit ${n}`;'), ['sql-interpolation']);
  assert.deepEqual(rules('declare const f: () => string; export const a = `select a from t limit ${f()}`;'), ['sql-interpolation']);
});

test('allowlisted probes pass only in their file and only with the guard call', () => {
  for (const entry of ALLOWLIST) {
    const real = readFileSync(join(root, entry.file), 'utf8');
    assert.deepEqual(checkSource(entry.file, real), [], `${entry.file} should pass via allowlist`);
    // Same text under another name is not exempt.
    assert.ok(checkSource('packages/query-engine/src/other.ts', real).length > 0, 'allowlist must be file-specific');
    // Removing the guard call removes the exemption.
    const unguarded = real.replaceAll(`${entry.guard}(`, 'noop(');
    assert.ok(checkSource(entry.file, unguarded).length > 0, 'allowlist must require the guard');
  }
});

test('the repository scope is clean', () => {
  assert.deepEqual(checkPaths(DEFAULT_TARGETS), []);
});

test('CLI: exit 0 on pass fixtures, exit 1 with file:line: rule on fail fixtures', () => {
  const ok = spawnSync(process.execPath, [script, passDir], { encoding: 'utf8', cwd: root });
  assert.equal(ok.status, 0, ok.stderr);
  const bad = spawnSync(process.execPath, [script, failDir], { encoding: 'utf8', cwd: root });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /query_concat\.ts:\d+: dynamic-argument: /);
  assert.match(bad.stderr, /sql_raw\.ts:\d+: raw-api: /);
});

test('CLI: default run passes on the repository', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8', cwd: root });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /check-no-string-sql: ok/);
});
