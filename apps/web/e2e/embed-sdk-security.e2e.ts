import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { expect as baseExpect, test, type APIRequestContext } from '@playwright/test';
import { mkUser, newRunId, signIn, svc } from './helpers';
import { cleanupEmbed, leftoverCount, mkWorkspace, seedDemoDashboard } from './embed-helpers';

/**
 * Embed SDK security e2e against a live deployment (docs/specs/embed-sdk.md section 10).
 *
 * Skipped cleanly unless ALL of these are set:
 *   NOESIS_EMBED_E2E=1                       opt in
 *   PLAYWRIGHT_BASE_URL=https://<preview>    non-local deployment with the embed env provisioned
 *                                            (NOESIS_EMBED_SIGNING_KEY, NOESIS_TENANT_HASH_SECRET,
 *                                            NOESIS_RATE_LIMIT_IP_SECRET)
 *   E2E_KNOWN_READONLY_BUGS=1                only while the demo read-only verdict bug is open
 *   NOESIS_TEST_SUPABASE_* (root .env.local) same as the other e2e files
 * Optional: VERCEL_OIDC_TOKEN for deployment protection (see playwright.config.ts).
 */
const base = process.env.PLAYWRIGHT_BASE_URL ?? '';
const enabled = process.env.NOESIS_EMBED_E2E === '1' && base !== '' && new URL(base).hostname !== 'localhost';
test.skip(!enabled, 'set NOESIS_EMBED_E2E=1 and a non-local PLAYWRIGHT_BASE_URL (see file header)');

const expect = baseExpect.configure({ timeout: 30_000 });
const runId = newRunId();
const slug = `e2e-${runId}-sdksec`;
const ORIGIN = 'https://sdk-e2e.example.com';
const userIds: string[] = [];
const workspaceIds: string[] = [];
let workspaceId = '';
let dashboardId = '';
let kpiChartId = '';
let apiKey = '';
let apiKeyId = '';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

async function mint(req: APIRequestContext, body: Record<string, unknown>, key = apiKey, headers: Record<string, string> = {}) {
  return req.post('/api/v1/embed-tokens', { headers: { authorization: `Bearer ${key}`, ...headers }, data: { dashboardId, ...body } });
}
async function token(req: APIRequestContext, tenantValue: string, extra: Record<string, unknown> = {}): Promise<string> {
  const r = await mint(req, { tenantValue, ...extra });
  expect(r.status(), await r.text()).toBe(201);
  return ((await r.json()) as { token: string }).token;
}
const auth = (t: string, origin: string | null = ORIGIN) => ({ authorization: `Bearer ${t}`, ...(origin ? { origin } : {}) });
const getDash = (req: APIRequestContext, t: string, origin: string | null = ORIGIN, id = dashboardId) =>
  req.get(`/api/v1/embed/dashboards/${id}`, { headers: auth(t, origin) });
const query = (req: APIRequestContext, t: string, data: unknown, origin: string | null = ORIGIN) =>
  req.post('/api/v1/embed/query', { headers: auth(t, origin), data });
const code = async (r: { json(): Promise<unknown> }) => ((await r.json()) as { error?: { code?: string } }).error?.code;

async function sumFor(tenant: string): Promise<number> {
  const { data } = await svc.from('noesis_demo_orders').select('amount_inr').eq('tenant_id', tenant).limit(100000);
  return (data ?? []).reduce((n: number, r: { amount_inr: number | string }) => n + Number(r.amount_inr), 0);
}

test.beforeAll(async ({ browser }) => {
  const owner = await mkUser(runId, 'sdkown');
  userIds.push(owner.id);
  workspaceId = await mkWorkspace(slug, `E2E ${runId} sdk security`, owner.id);
  workspaceIds.push(workspaceId);
  const page = await browser.newPage({ baseURL: base });
  await signIn(page, owner.email, `/app/${slug}`);
  const seeded = await seedDemoDashboard(page, workspaceId, base, runId);
  dashboardId = seeded.dashboardId;
  const pub = await page.request.post(`/api/v1/dashboards/${dashboardId}/publish`, {
    headers: { origin: new URL(base).origin },
    data: {},
  });
  expect(pub.status(), await pub.text()).toBeLessThan(300);
  await page.close();
  const dash = await svc.from('noesis_dashboards').select('published_spec').eq('id', dashboardId).single();
  const charts = (dash.data?.published_spec as { charts?: { id: string; type: string }[] } | null)?.charts ?? [];
  kpiChartId = charts.find((c) => c.type === 'kpi')?.id ?? charts[0]?.id ?? '';
  apiKey = `nk_${randomBytes(48).toString('base64').replace(/[^A-Za-z0-9]/g, '').padEnd(43, 'a').slice(0, 43)}`;
  const k = await svc
    .from('noesis_api_keys')
    .insert({ workspace_id: workspaceId, name: 'e2e', key_prefix: apiKey.slice(0, 11), key_hash: sha(apiKey), created_by: owner.id })
    .select('id')
    .single();
  apiKeyId = k.data?.id as string;
  await svc.from('noesis_embed_origins').insert({ workspace_id: workspaceId, origin: ORIGIN });
});

test.afterAll(async () => {
  if (!enabled) return;
  await svc.from('noesis_api_keys').delete().eq('workspace_id', workspaceId);
  await svc.from('noesis_embed_origins').delete().eq('workspace_id', workspaceId);
  await cleanupEmbed(workspaceIds, userIds);
  expect(await leftoverCount(workspaceIds)).toBe(0);
});

test('cross-tenant: token A never returns B totals, and each total equals the direct demo sum', async ({ request }) => {
  const totals: Record<string, number> = {};
  for (const t of ['acme', 'globex']) {
    const r = await query(request, await token(request, t), { kind: 'chart', chartId: kpiChartId });
    expect(r.status()).toBe(200);
    totals[t] = Number(((await r.json()) as { rows: unknown[][] }).rows[0]?.[0]);
    expect(totals[t]).toBeCloseTo(await sumFor(t), 0);
  }
  expect(totals['acme']).not.toBe(totals['globex']);
});

test('forged, alg none, alg confusion and tampered tokens are 401 invalid_token without ACAO', async ({ request }) => {
  const good = await token(request, 'acme');
  const [h, p, s] = good.split('.') as [string, string, string];
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString()) as Record<string, unknown>;
  const swapped = b64u({ ...claims, tenant_value: 'globex' });
  const forgedSig = createHmac('sha256', randomBytes(32)).update(`${h}.${p}`).digest('base64url');
  const rs = b64u({ alg: 'RS256', typ: 'JWT', kid: 'v1' });
  const cases: Record<string, string> = {
    'alg none': `${b64u({ alg: 'none', typ: 'JWT' })}.${swapped}.`,
    'forged signature': `${h}.${p}.${forgedSig}`,
    'payload swapped under a valid signature': `${h}.${swapped}.${s}`,
    'RS256 with HMAC of a public key': `${rs}.${p}.${createHmac('sha256', '-----BEGIN PUBLIC KEY-----').update(`${rs}.${p}`).digest('base64url')}`,
    garbage: 'x.y.z',
  };
  for (const [name, t] of Object.entries(cases)) {
    const r = await getDash(request, t);
    expect(r.status(), name).toBe(401);
    expect(await code(r), name).toBe('invalid_token');
    expect(r.headers()['access-control-allow-origin'], name).toBeUndefined();
  }
});

test('wrong audience, origin spoof, missing origin', async ({ request }) => {
  const t = await token(request, 'acme');
  expect(await code(await getDash(request, t, ORIGIN, randomUUID()))).toBe('invalid_token');
  for (const origin of ['https://evil.example', null, `${ORIGIN}.evil.example`]) {
    const r = await getDash(request, t, origin);
    expect(r.status(), String(origin)).toBe(403);
    expect(r.headers()['access-control-allow-origin']).toBeUndefined();
  }
});

test('query_spec, tenant and datasetId tampering, disallowed filter and fixed-filter override are 400', async ({ request }) => {
  const t = await token(request, 'acme');
  for (const extra of [{ query: {} }, { tenant: 'globex' }, { datasetId: randomUUID() }]) {
    expect((await query(request, t, { kind: 'chart', chartId: kpiChartId, ...extra })).status()).toBe(400);
  }
  expect((await query(request, t, { kind: 'chart', chartId: kpiChartId, filterValues: { not_a_filter: 'x' } })).status()).toBe(400);
  const restricted = await token(request, 'acme', { allowedFilters: [] });
  expect((await query(request, restricted, { kind: 'chart', chartId: kpiChartId, filterValues: { region: 'West' } })).status()).toBe(400);
});

test('tenant_value injection strings return no rows, never other tenants', async ({ request }) => {
  for (const v of ["' or 1=1 --", 'acme%', "acme' --", 'ACME', 'acmé']) {
    const r = await mint(request, { tenantValue: v });
    if (r.status() !== 201) continue; // rejected at mint is fine
    const q = await query(request, ((await r.json()) as { token: string }).token, { kind: 'chart', chartId: kpiChartId });
    const rows = ((await q.json()) as { rows?: unknown[][] }).rows ?? [];
    expect(rows.length === 0 || Number(rows[0]?.[0] ?? 0) === 0, JSON.stringify(v)).toBe(true);
  }
});

test('browser calls to mint are rejected', async ({ request }) => {
  for (const headers of [{ origin: ORIGIN }, { 'sec-fetch-site': 'cross-site' }]) {
    const r = await mint(request, { tenantValue: 'acme' }, apiKey, headers);
    expect(r.status()).toBe(403);
  }
});

test('rate limit: one token over 300/min is 429 with Retry-After', async ({ request }) => {
  const t = await token(request, 'acme');
  const statuses: number[] = [];
  let retry: string | undefined;
  for (let i = 0; i < 14; i += 1) {
    const batch = await Promise.all(Array.from({ length: 25 }, () => getDash(request, t)));
    for (const r of batch) {
      statuses.push(r.status());
      if (r.status() === 429) retry = r.headers()['retry-after'];
    }
  }
  expect(statuses).toContain(429);
  expect(Number(retry)).toBeGreaterThanOrEqual(1);
});

test('replay after expiry is a readable expired_token for an allowed origin only', async ({ request }) => {
  test.setTimeout(240_000);
  const t = await token(request, 'acme', { expiresIn: 60 });
  await new Promise((r) => setTimeout(r, 100_000)); // 60 s lifetime + 30 s tolerance + margin
  const ok = await getDash(request, t);
  expect(ok.status()).toBe(401);
  expect(await code(ok)).toBe('expired_token');
  expect(ok.headers()['access-control-allow-origin']).toBe(ORIGIN);
  expect((await getDash(request, t, 'https://evil.example')).headers()['access-control-allow-origin']).toBeUndefined();
});

test('unpublished dashboard is 404 and a revoked API key kills a still-valid token', async ({ request }) => {
  const t = await token(request, 'acme');
  await svc.from('noesis_dashboards').update({ status: 'draft' }).eq('id', dashboardId);
  expect((await getDash(request, t)).status()).toBe(404);
  await svc.from('noesis_dashboards').update({ status: 'published' }).eq('id', dashboardId);
  expect((await getDash(request, t)).status()).toBe(200);
  await svc.from('noesis_api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', apiKeyId);
  const r = await getDash(request, t);
  expect(r.status()).toBe(401);
  expect(await code(r)).toBe('invalid_token');
  expect((await mint(request, { tenantValue: 'acme' })).status()).toBe(401);
});

test.fixme('XSS payload in demo data and chart title does not execute', async () => {
  // Needs the SDK rendered in a host page (examples/nextjs-host) with a hostile chart title; add once the host is deployed.
});
