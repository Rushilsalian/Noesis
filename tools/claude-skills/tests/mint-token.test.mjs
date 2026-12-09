// node --test tools/claude-skills/tests/mint-token.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../noesis-embed/scripts/mint-token.mjs', import.meta.url));
const KEY = `nk_${'B'.repeat(43)}`;
const DASH = '6f1c2b0e-8a4d-4f5e-9b7a-2c3d4e5f6a7b';

function run(args, env) {
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, ...args], { env: { PATH: process.env.PATH, ...env } }, (err, stdout, stderr) =>
      resolve({ code: err ? err.code : 0, stdout, stderr }),
    );
  });
}

async function withApi(status, body, fn) {
  const seen = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      seen.push({ url: req.url, auth: req.headers.authorization, origin: req.headers.origin, body: JSON.parse(raw) });
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`, seen);
  } finally {
    server.close();
  }
}

test('mints with bearer key from env and prints token JSON', async () => {
  await withApi(200, { token: 't', expiresAt: '2026-12-10T00:05:00Z', dashboardId: DASH }, async (base, seen) => {
    const r = await run([DASH, '42', '--number', '--ttl', '120'], { NOESIS_API_KEY: KEY, NOESIS_BASE_URL: base });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).token, 't');
    assert.equal(seen[0].url, '/api/v1/embed-tokens');
    assert.equal(seen[0].auth, `Bearer ${KEY}`);
    assert.equal(seen[0].origin, undefined);
    assert.deepEqual(seen[0].body, { dashboardId: DASH, tenantValue: 42, expiresIn: 120 });
  });
});

test('reports API errors without printing the key', async () => {
  await withApi(403, { error: { code: 'origin_not_allowed', message: 'no' } }, async (base) => {
    const r = await run([DASH, 'acme'], { NOESIS_API_KEY: KEY, NOESIS_BASE_URL: base });
    assert.equal(r.code, 1);
    assert.match(r.stderr, /origin_not_allowed/);
    assert.ok(!r.stderr.includes(KEY) && !r.stdout.includes(KEY));
  });
});

test('validates input before any request', async () => {
  assert.equal((await run(['not-a-uuid', 'a'], { NOESIS_API_KEY: KEY })).code, 2);
  assert.equal((await run([DASH, 'a', '--ttl', '5000'], { NOESIS_API_KEY: KEY })).code, 2);
  assert.equal((await run([DASH, 'a'], {})).code, 2);
  assert.equal((await run([DASH, 'a'], { NOESIS_API_KEY: KEY, NOESIS_BASE_URL: 'http://evil.example' })).code, 2);
});
