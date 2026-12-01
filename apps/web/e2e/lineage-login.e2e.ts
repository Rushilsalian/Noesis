import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  expect,
  request as pwRequest,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { cleanupUsers, mkUser, newRunId, signIn, svc } from './helpers';

// Local only: dev server on :3000, dev Supabase project, uv. Runs the REAL `noesis-lineage login`
// against the local server with an isolated credentials directory (never the developer's).
const BASE = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
const CLI_DIR = resolve(process.cwd(), '..', '..', 'tools', 'lineage-cli');
const GOLDEN = 'tests/fixtures/expected/lineage.json';
const CODE_RE = /enter the code: ([A-Z2-9]{8})/;

test.describe.configure({ mode: 'serial' });

const runId = newRunId();
const userIds: string[] = [];
let configDir = '';
let a: { id: string; email: string };
let ctxA: BrowserContext;
let anon: APIRequestContext;

/** platformdirs ignores env vars on Windows, so a sitecustomize shim redirects its config dir. */
function cliEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const shim = join(configDir, 'shim');
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NOESIS_API_URL: BASE,
    PYTHONPATH: shim,
    NOESIS_TEST_CONFIG_DIR: join(configDir, 'cfg'),
    ...extra,
  };
  delete env.NOESIS_TOKEN;
  return env;
}

const credentialsFile = (): string => join(configDir, 'cfg', 'credentials.json');

function cliSync(args: string[]): { code: number; out: string; err: string } {
  const res = spawnSync('uv', ['run', 'noesis-lineage', ...args], {
    cwd: CLI_DIR,
    encoding: 'utf8',
    timeout: 180_000,
    env: cliEnv(),
  });
  return { code: res.status ?? -1, out: res.stdout ?? '', err: res.stderr ?? '' };
}

interface LoginRun {
  userCode: Promise<string>;
  done: Promise<{ code: number; out: string; err: string }>;
}

function startLogin(): LoginRun {
  const child = spawn('uv', ['run', 'noesis-lineage', 'login'], { cwd: CLI_DIR, env: cliEnv() });
  let out = '';
  let err = '';
  let resolveCode: (c: string) => void = () => undefined;
  let rejectCode: (e: Error) => void = () => undefined;
  const userCode = new Promise<string>((res, rej) => {
    resolveCode = res;
    rejectCode = rej;
  });
  child.stdout.on('data', (d: Buffer) => (out += d.toString()));
  child.stderr.on('data', (d: Buffer) => {
    err += d.toString();
    const m = CODE_RE.exec(err);
    if (m?.[1]) resolveCode(m[1]);
  });
  const done = new Promise<{ code: number; out: string; err: string }>((res) => {
    child.on('close', (code) => {
      rejectCode(new Error(`login exited before printing a code: ${err}`));
      res({ code: code ?? -1, out, err });
    });
  });
  return { userCode, done };
}

async function enterCode(page: Page, code: string): Promise<void> {
  await page.goto('/cli/device');
  await page.getByLabel('Code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Only approve if you just ran')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  configDir = mkdtempSync(join(tmpdir(), 'noesis-login-e2e-'));
  const shimDir = join(configDir, 'shim');
  spawnSync('node', ['-e', `require('fs').mkdirSync(${JSON.stringify(shimDir)},{recursive:true})`]);
  writeFileSync(
    join(shimDir, 'sitecustomize.py'),
    [
      'import os, platformdirs',
      "_d = os.environ.get('NOESIS_TEST_CONFIG_DIR')",
      'if _d:',
      '    platformdirs.user_config_dir = lambda *a, **k: _d',
      '',
    ].join('\n'),
  );
  a = await mkUser(runId, 'la');
  userIds.push(a.id);
  ctxA = await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 900 } });
  const page = await ctxA.newPage();
  await signIn(page, a.email, '/app');
  await page.waitForURL(/\/app/);
  await page.close();
  anon = await pwRequest.newContext({ baseURL: BASE });
});

test.afterAll(async () => {
  const errs: string[] = [];
  try {
    const { data: rows } = await svc
      .from('noesis_lineage_reports')
      .select('id, storage_path')
      .in('owner_id', userIds);
    const paths = (rows ?? []).map((r: { storage_path: string }) => r.storage_path);
    if (paths.length > 0) await svc.storage.from('noesis-lineage').remove(paths);
    const del = await svc.from('noesis_lineage_reports').delete().in('owner_id', userIds);
    if (del.error) errs.push(`reports: ${del.error.message}`);
    const tok = await svc.from('noesis_cli_tokens').delete().in('user_id', userIds);
    if (tok.error) errs.push(`tokens: ${tok.error.message}`);
    const dc = await svc.from('noesis_cli_device_codes').delete().in('user_id', userIds);
    if (dc.error) errs.push(`device codes: ${dc.error.message}`);
    await cleanupUsers(userIds);
  } finally {
    await ctxA?.close();
    await anon?.dispose();
    if (configDir) rmSync(configDir, { recursive: true, force: true });
  }
  if (errs.length > 0) throw new Error(`lineage-login cleanup: ${errs.join('; ')}`);
});

test('approval page: no ?code= prefill, a typed code, then a context screen', async () => {
  const login = startLogin();
  const code = await login.userCode;
  const page = await ctxA.newPage();

  await page.goto(`/cli/device?code=${code}`);
  await expect(page.getByLabel('Code')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();

  await page.getByLabel('Code').fill('ZZZZZZZZ');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('main [role=alert]')).toContainText('not found or has expired');

  await page.getByLabel('Code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Only approve if you just ran')).toBeVisible();
  await expect(page.getByText(/less than a minute ago|\d+ min ago/)).toBeVisible();
  await expect(page.getByText('Approximate location')).toBeVisible();
  await expect(page.getByText('Reported by the device, unverified:')).toBeVisible();
  await expect(page.getByText('noesis-lineage', { exact: true })).toBeVisible();
  await expect(page.getByText('Version')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();

  // Deny: the CLI exits cleanly with access_denied, nothing is stored.
  await page.getByRole('button', { name: 'Deny' }).click();
  await expect(page.getByText('Request denied. Nothing was authorised.')).toBeVisible();
  await page.close();

  const res = await login.done;
  expect(res.code).toBe(1);
  expect(res.err).toContain('denied');
  expect(res.err).not.toContain('Traceback');
  expect(res.out).not.toMatch(/nlc_/);
  expect(existsSync(credentialsFile())).toBe(false);
  const rows = await svc
    .from('noesis_cli_tokens')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', a.id);
  expect(rows.count).toBe(0);
});

test('login -> approve -> token stored (never printed) -> share works -> logout revokes', async () => {
  const login = startLogin();
  const code = await login.userCode;
  const page = await ctxA.newPage();
  await enterCode(page, code);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('CLI authorised.')).toBeVisible();
  await page.close();

  const res = await login.done;
  expect(res.code, res.err).toBe(0);
  expect(res.out).toContain('Logged in to');
  // The account is shown masked (n***@e***.com), never the full e-mail.
  expect(res.out).toContain('Logged in as n***@e***.com');
  expect(res.out + res.err).not.toContain(a.email);
  expect(readFileSync(credentialsFile(), 'utf8')).not.toContain(a.email);
  expect(existsSync(credentialsFile())).toBe(true);
  const stored = JSON.parse(readFileSync(credentialsFile(), 'utf8')) as Record<string, unknown>;
  const token = JSON.stringify(stored).match(/nlc_[A-Za-z0-9]+/)?.[0] ?? '';
  expect(token.length).toBeGreaterThan(20);
  expect(res.out + res.err).not.toContain(token);

  // A subsequent share uses the stored credentials (no NOESIS_TOKEN).
  const shared = cliSync(['share', '-i', GOLDEN, '--visibility', 'private', '--yes']);
  expect(shared.code, shared.err).toBe(0);
  expect(shared.out).toMatch(/\/lineage\/s\/[A-Za-z0-9]{22}/);
  expect(shared.out + shared.err).not.toContain(token);
  expect(shared.err).toContain('n***@e***.com');

  // The token works against the API until logout.
  const hdr = { Authorization: `Bearer ${token}` };
  expect((await anon.get('/api/v1/lineage/reports', { headers: hdr })).status()).toBe(200);

  const out = cliSync(['logout']);
  expect(out.code, out.err).toBe(0);
  expect(out.out).toContain('revoked');
  expect(existsSync(credentialsFile())).toBe(false);
  const row = await svc
    .from('noesis_cli_tokens')
    .select('revoked_at')
    .eq('token_prefix', token.slice(0, 8))
    .single();
  expect(row.data?.revoked_at).not.toBeNull();
  expect((await anon.get('/api/v1/lineage/reports', { headers: hdr })).status()).toBe(401);
  const reuse = spawnSync('uv', ['run', 'noesis-lineage', 'share', '-i', GOLDEN, '--yes'], {
    cwd: CLI_DIR,
    encoding: 'utf8',
    env: cliEnv({ NOESIS_TOKEN: token }),
  });
  expect(reuse.status).not.toBe(0);
  expect((reuse.stderr ?? '') + (reuse.stdout ?? '')).not.toContain('Traceback');
});

test('/cli/tokens lists the token and revoking there gives 401 on next use', async () => {
  const login = startLogin();
  const code = await login.userCode;
  const page = await ctxA.newPage();
  await enterCode(page, code);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('CLI authorised.')).toBeVisible();
  const res = await login.done;
  expect(res.code, res.err).toBe(0);
  const stored = readFileSync(credentialsFile(), 'utf8');
  const token = stored.match(/nlc_[A-Za-z0-9]+/)?.[0] ?? '';
  const prefix = token.slice(0, 8);
  const hdr = { Authorization: `Bearer ${token}` };
  expect((await anon.get('/api/v1/lineage/reports', { headers: hdr })).status()).toBe(200);

  await page.goto('/cli/tokens');
  const item = page.locator('li', { hasText: prefix });
  await expect(item).toBeVisible();
  await expect(item).toContainText('noesis-lineage');
  await item.getByRole('button', { name: 'Revoke' }).click();
  await expect(page.locator('li', { hasText: prefix })).toContainText('Revoked');
  await page.close();

  expect((await anon.get('/api/v1/lineage/reports', { headers: hdr })).status()).toBe(401);
  const fail = cliSync(['share', '-i', GOLDEN, '--visibility', 'private', '--yes']);
  expect(fail.code).not.toBe(0);
  expect(fail.out + fail.err).not.toContain('Traceback');
  expect(fail.out + fail.err).not.toContain(token);
});
