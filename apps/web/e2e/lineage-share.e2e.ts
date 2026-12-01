import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import {
  expect,
  request as pwRequest,
  test,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
} from '@playwright/test';
import { cleanupUsers, mkUser, newRunId, signIn, svc } from './helpers';

// Local only: needs the dev server on :3000 (`pnpm -F web dev` or `start`), the dev Supabase
// project (root .env.local) and uv. Drives the real device-code flow, then the real CLI.
const BASE = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';
const CLI_DIR = resolve(process.cwd(), '..', '..', 'tools', 'lineage-cli');
const GOLDEN = 'tests/fixtures/expected/lineage.json';
const SLUG_URL = /\/lineage\/s\/([A-Za-z0-9]{22})/;
type Visibility = 'private' | 'unlisted' | 'public';
const VIS: Visibility[] = ['private', 'unlisted', 'public'];

test.describe.configure({ mode: 'serial' });

const runId = newRunId();
const userIds: string[] = [];
const slugs = {} as Record<Visibility, string>;
let a: { id: string; email: string };
let b: { id: string; email: string };
let token = '';
let ctxA: BrowserContext;
let ctxB: BrowserContext;
let anon: APIRequestContext;

function runCli(
  env: Record<string, string>,
  visibility: Visibility,
): { code: number; out: string; err: string } {
  const res = spawnSync(
    'uv',
    ['run', 'noesis-lineage', 'share', '-i', GOLDEN, '--visibility', visibility, '--yes'],
    {
      cwd: CLI_DIR,
      encoding: 'utf8',
      timeout: 180_000,
      env: { ...process.env, NOESIS_API_URL: BASE, ...env },
    },
  );
  return { code: res.status ?? -1, out: res.stdout ?? '', err: res.stderr ?? '' };
}

async function newContext(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
}

test.beforeAll(async ({ browser }) => {
  a = await mkUser(runId, 'sa');
  b = await mkUser(runId, 'sb');
  userIds.push(a.id, b.id);
  ctxA = await newContext(browser);
  ctxB = await newContext(browser);
  const pa = await ctxA.newPage();
  await signIn(pa, a.email, '/app');
  await pa.waitForURL(/\/app/);
  await pa.close();
  const pb = await ctxB.newPage();
  await signIn(pb, b.email, '/app');
  await pb.waitForURL(/\/app/);
  await pb.close();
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
    if (paths.length > 0) {
      const rm = await svc.storage.from('noesis-lineage').remove(paths);
      if (rm.error) errs.push(`storage: ${rm.error.message}`);
    }
    const del = await svc.from('noesis_lineage_reports').delete().in('owner_id', userIds);
    if (del.error) errs.push(`reports: ${del.error.message}`);
    const tok = await svc.from('noesis_cli_tokens').delete().in('user_id', userIds);
    if (tok.error) errs.push(`tokens: ${tok.error.message}`);
    const dc = await svc.from('noesis_cli_device_codes').delete().in('user_id', userIds);
    if (dc.error) errs.push(`device codes: ${dc.error.message}`);
    await cleanupUsers(userIds);
    const left = await svc
      .from('noesis_lineage_reports')
      .select('id', { count: 'exact', head: true })
      .in('owner_id', userIds);
    if ((left.count ?? 0) > 0) errs.push(`${left.count} reports left`);
  } finally {
    await ctxA?.close();
    await ctxB?.close();
    await anon?.dispose();
  }
  if (errs.length > 0) throw new Error(`lineage-share cleanup: ${errs.join('; ')}`);
});

test('device flow: pending, approve as A on /cli/device, token issued once', async () => {
  const start = await anon.post('/api/v1/cli/device', { data: {} });
  expect(start.status()).toBe(201);
  const dev = (await start.json()) as {
    deviceCode: string;
    userCode: string;
    verificationUri: string;
  };
  expect(dev.verificationUri).toContain('/cli/device');

  const pending = await anon.post('/api/v1/cli/device/token', {
    data: { deviceCode: dev.deviceCode },
  });
  expect(pending.status()).toBe(400);
  expect(JSON.stringify(await pending.json())).toContain('authorization_pending');

  // An unauthenticated approve is refused.
  const noAuth = await anon.post('/api/v1/cli/device/approve', {
    data: { userCode: dev.userCode },
  });
  expect([401, 403]).toContain(noAuth.status());

  const page = await ctxA.newPage();
  await page.goto('/cli/device');
  await page.getByLabel('Code').fill(dev.userCode);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('CLI authorised.')).toBeVisible();
  await page.close();

  const issued = await anon.post('/api/v1/cli/device/token', {
    data: { deviceCode: dev.deviceCode },
  });
  expect(issued.status()).toBe(200);
  const body = (await issued.json()) as { token: string; expiresAt: string };
  expect(body.token).toMatch(/^nlc_[A-Za-z0-9]+$/);
  token = body.token;
  const row = await svc
    .from('noesis_cli_tokens')
    .select('user_id, scopes')
    .eq('token_prefix', token.slice(0, 8))
    .single();
  expect(row.data).toEqual({ user_id: a.id, scopes: ['lineage:share'] });

  const again = await anon.post('/api/v1/cli/device/token', {
    data: { deviceCode: dev.deviceCode },
  });
  expect(again.status()).toBe(400);
  expect(JSON.stringify(await again.json())).toContain('expired_token');
});

for (const visibility of VIS) {
  test(`CLI share (${visibility}) prints a /lineage/s/<slug> URL`, async () => {
    const res = runCli({ NOESIS_TOKEN: token }, visibility);
    expect(res.code, `${res.out}\n${res.err}`).toBe(0);
    const m = SLUG_URL.exec(res.out);
    expect(m, res.out).not.toBeNull();
    slugs[visibility] = m?.[1] as string;
    expect(res.out + res.err).not.toContain(token);
    const row = await svc
      .from('noesis_lineage_reports')
      .select('owner_id, visibility, status')
      .eq('share_slug', slugs[visibility])
      .single();
    expect(row.data).toEqual({ owner_id: a.id, visibility, status: 'ready' });
  });
}

test('owner A sees the graph at /lineage/s/<slug> for all three visibilities', async () => {
  for (const v of VIS) {
    const page = await ctxA.newPage();
    const res = await page.goto(`/lineage/s/${slugs[v]}`);
    expect(res?.status(), v).toBe(200);
    await expect(page.getByLabel('Lineage graph'), v).toBeVisible({ timeout: 30_000 });
    await page.close();
  }
});

test('private: B and anon get 404 on the page and the by-slug API (never 403)', async ({
  browser,
}) => {
  const slug = slugs.private;
  const anonCtx = await newContext(browser);
  try {
    for (const [label, ctx] of [
      ['B', ctxB],
      ['anon', anonCtx],
    ] as const) {
      const res = await ctx.request.get(`/api/v1/lineage/reports/by-slug/${slug}`);
      expect(res.status(), `${label} api`).toBe(404);
      const body = await res.text();
      expect(body).not.toContain('downloadUrl');
      expect(body).not.toContain(a.id);

      const page = await ctx.newPage();
      const nav = await page.goto(`/lineage/s/${slug}`);
      expect(nav?.status(), `${label} page`).toBe(404);
      await expect(page.getByLabel('Lineage graph')).toHaveCount(0);
      await page.close();
    }
  } finally {
    await anonCtx.close();
  }
  // a slug that does not exist looks identical
  const missing = await anon.get(`/api/v1/lineage/reports/by-slug/${'Z'.repeat(22)}`);
  expect(missing.status()).toBe(404);
});

test('unlisted and public open for B (signed in, non-owner) and anon', async ({ browser }) => {
  const anonCtx = await newContext(browser);
  try {
    for (const v of ['unlisted', 'public'] as const) {
      for (const [label, ctx] of [
        ['B', ctxB],
        ['anon', anonCtx],
      ] as const) {
        const api = await ctx.request.get(`/api/v1/lineage/reports/by-slug/${slugs[v]}`);
        expect(api.status(), `${label} ${v} api`).toBe(200);
        const body = (await api.json()) as { report: Record<string, unknown>; downloadUrl: string };
        expect(body.downloadUrl).toContain('/storage/v1/object/sign/noesis-lineage/');
        expect(body.report).not.toHaveProperty('ownerId');
        expect(body.report).not.toHaveProperty('storagePath');
        expect(api.headers()['x-robots-tag'] ?? '', `${label} ${v}`).toBe(
          v === 'public' ? '' : 'noindex',
        );

        const page = await ctx.newPage();
        const nav = await page.goto(`/lineage/s/${slugs[v]}`);
        expect(nav?.status(), `${label} ${v} page`).toBe(200);
        await expect(page.getByLabel('Lineage graph'), `${label} ${v}`).toBeVisible({
          timeout: 30_000,
        });
        const robots = await page.locator('meta[name=robots]').first().getAttribute('content');
        if (v === 'unlisted') expect(robots ?? '').toContain('noindex');
        else expect(robots ?? '').not.toContain('noindex');
        await page.close();
      }
    }
  } finally {
    await anonCtx.close();
  }
});

test('private page carries noindex for the owner too', async () => {
  const page = await ctxA.newPage();
  await page.goto(`/lineage/s/${slugs.private}`);
  expect(await page.locator('meta[name=robots]').first().getAttribute('content')).toContain(
    'noindex',
  );
  await page.close();
});

test('the CLI rejects a tampered token cleanly and creates no report', async () => {
  const before = await svc
    .from('noesis_lineage_reports')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', a.id);
  const tampered = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
  for (const bad of [tampered, 'nlc_notarealtoken0000000000000000', 'garbage']) {
    const res = runCli({ NOESIS_TOKEN: bad }, 'private');
    expect(res.code, bad).not.toBe(0);
    const text = res.out + res.err;
    expect(text).not.toContain('Traceback');
    // The CLI shows only a short prefix of the token, never the whole value.
    if (bad.length > 12) expect(text).not.toContain(bad);
    expect(text.trim().length).toBeGreaterThan(0);
  }
  const after = await svc
    .from('noesis_lineage_reports')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', a.id);
  expect(after.count).toBe(before.count);
});

test('expired and revoked tokens are rejected by the CLI and the API', async () => {
  const hdr = { Authorization: `Bearer ${token}` };
  expect((await anon.get('/api/v1/lineage/reports', { headers: hdr })).status()).toBe(200);

  const prefix = token.slice(0, 8);
  const past = new Date(Date.now() - 60_000).toISOString();
  expect(
    (await svc.from('noesis_cli_tokens').update({ expires_at: past }).eq('token_prefix', prefix))
      .error,
  ).toBeNull();
  expect((await anon.get('/api/v1/lineage/reports', { headers: hdr })).status()).toBe(401);
  const expired = runCli({ NOESIS_TOKEN: token }, 'private');
  expect(expired.code).not.toBe(0);
  expect(expired.out + expired.err).not.toContain('Traceback');
  expect(expired.out + expired.err).not.toContain(token);

  const future = new Date(Date.now() + 3_600_000).toISOString();
  await svc
    .from('noesis_cli_tokens')
    .update({ expires_at: future, revoked_at: new Date().toISOString() })
    .eq('token_prefix', prefix);
  expect((await anon.get('/api/v1/lineage/reports', { headers: hdr })).status()).toBe(401);
  const revoked = runCli({ NOESIS_TOKEN: token }, 'private');
  expect(revoked.code).not.toBe(0);
  expect(revoked.out + revoked.err).not.toContain('Traceback');

  const count = await svc
    .from('noesis_lineage_reports')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', a.id);
  expect(count.count).toBe(3);
});
