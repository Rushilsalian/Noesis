import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OTHER,
  USER,
  makeFakeService,
  type Call,
  type Reply,
} from '../test-fakes';
import { resetRateLimits } from '../rate-limit';
import { sha256Hex } from '../generators';

const h = vi.hoisted(() => ({ service: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  createCliSession: async (input: {
    userId: string;
    name: string;
    rawToken: string;
    scopes: readonly string[];
    ttlDays?: number;
  }) => {
    const svc = h.service as { from: (t: string) => { insert: (row: unknown) => Promise<{ error: unknown }> } };
    const expiresAt = new Date(Date.now() + (input.ttlDays ?? 90) * 86_400_000).toISOString();
    const res = await svc.from('noesis_cli_tokens').insert({
      user_id: input.userId,
      name: input.name,
      token_prefix: input.rawToken.slice(0, 8),
      token_hash: sha256Hex(input.rawToken),
      scopes: [...input.scopes],
      expires_at: expiresAt,
    });
    if (res?.error) return null;
    return { id: 'cli-ses-1', expiresAt };
  },
  authenticateCliSession: async () => null,
}));

import { hashIp, maskEmail } from '../devices';
import { createLineageApi } from '.';

const api = createLineageApi({ publicBaseUrl: () => undefined });
const start = api.cliDevice.POST;
const approve = api.cliDeviceApprove.POST;
const deny = api.cliDeviceDeny.POST;
const lookup = api.cliDeviceLookup.POST;
const exchange = api.cliDeviceToken.POST;
const listTokens = api.cliTokens.GET;
const revoke = api.cliToken.DELETE;
const revokeCurrent = api.cliTokenCurrent.DELETE;

const DEVICE_CODE = 'D'.repeat(43);
const TOKEN_ID = '44444444-4444-4444-8444-444444444444';

let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeService>;

const json = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://app.example.com${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  replies = () => ({});
  fake = makeFakeService((c) => replies(c));
  h.service = fake.client;
});

const startReq = (headers: Record<string, string> = {}, body?: unknown) =>
  new Request('https://app.example.com/api/v1/cli/device', {
    method: 'POST',
    headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const hmac = (ip: string) => createHmac('sha256', 'test-ip-secret').update(ip).digest('hex');

describe('POST /api/v1/cli/device (start)', () => {
  beforeEach(() => {
    vi.stubEnv('IP_HASH_SECRET', 'test-ip-secret');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('201 returns codes and stores hashes plus device context; no raw IP anywhere', async () => {
    replies = (c) => (c.op === 'select' ? { count: 0 } : {});
    const res = await start(
      startReq(
        {
          'x-forwarded-for': '203.0.113.9, 10.0.0.1',
          'x-vercel-ip-country': 'au',
          'user-agent': `noesis-lineage/0.1 ${'x'.repeat(400)}`,
        },
        { clientName: 'noesis-lineage', clientVersion: '0.1.0' },
      ),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      verificationUri: 'https://app.example.com/cli/device',
      expiresIn: 600,
      interval: 5,
    });
    expect(body.userCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const [ins] = fake.ops('noesis_cli_device_codes', 'insert');
    const stored = ins?.values as Record<string, string>;
    expect(stored.device_code_hash).toBe(sha256Hex(body.deviceCode));
    expect(JSON.stringify(stored)).not.toContain(body.deviceCode);
    expect(stored.ip_hash).toBe(hmac('203.0.113.9'));
    expect(stored.ip_hash).not.toBe(sha256Hex('ip:203.0.113.9'));
    expect(stored.ip_country).toBe('AU');
    expect(stored.client_name).toBe('noesis-lineage');
    expect(stored.client_version).toBe('0.1.0');
    expect(stored.user_agent).toHaveLength(256);
    expect(JSON.stringify(stored)).not.toContain('203.0.113.9');
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('203.0.113.9');
  });

  it('body is optional; invalid body is 400', async () => {
    replies = (c) => (c.op === 'select' ? { count: 0 } : {});
    expect((await start(startReq())).status).toBe(201);
    expect((await start(startReq({}, { clientName: '' }))).status).toBe(400);
    expect((await start(startReq({}, { clientVersion: 'v'.repeat(33) }))).status).toBe(400);
    expect((await start(startReq({}, { extra: 1 }))).status).toBe(400);
  });

  it('ignores a malformed country header', async () => {
    replies = (c) => (c.op === 'select' ? { count: 0 } : {});
    await start(startReq({ 'x-vercel-ip-country': 'XXX' }));
    const [ins] = fake.ops('noesis_cli_device_codes', 'insert');
    expect((ins?.values as Record<string, unknown>).ip_country).toBeNull();
  });

  it('retries on a user_code unique violation', async () => {
    let inserts = 0;
    replies = (c) => {
      if (c.op === 'insert') return inserts++ < 2 ? { error: { code: '23505' } } : {};
      return { count: 0 };
    };
    const res = await start(startReq());
    expect(res.status).toBe(201);
    expect(fake.ops('noesis_cli_device_codes', 'insert')).toHaveLength(3);
  });

  it('429 from a database count of 10 codes per ip_hash in the last hour', async () => {
    replies = (c) =>
      c.op === 'select' ? { count: c.filters.some(([k]) => k === 'eq:ip_hash') ? 10 : 0 } : {};
    const res = await start(startReq({ 'x-forwarded-for': '198.51.100.1' }));
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe('rate_limited');
    expect(fake.ops('noesis_cli_device_codes', 'insert')).toHaveLength(0);
    const q = fake.calls[0];
    expect(q?.filters).toContainEqual(['eq:ip_hash', hmac('198.51.100.1')]);
    expect(q?.filters.some(([k]) => k === 'gte:created_at')).toBe(true);
  });

  it('allows the 10th code (count 9); state lives in the database, not memory', async () => {
    replies = (c) =>
      c.op === 'select' ? { count: c.filters.some(([k]) => k === 'eq:ip_hash') ? 9 : 0 } : {};
    expect((await start(startReq())).status).toBe(201);
  });

  it('429 when the global pending cap is reached', async () => {
    replies = (c) =>
      c.op === 'select' ? { count: c.filters.some(([k]) => k === 'eq:status') ? 2000 : 0 } : {};
    const res = await start(startReq());
    expect(res.status).toBe(429);
    expect(fake.ops('noesis_cli_device_codes', 'insert')).toHaveLength(0);
  });

  it('fails closed (500, no DB work) in production without IP_HASH_SECRET', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('IP_HASH_SECRET', '');
    const res = await start(startReq());
    expect(res.status).toBe(500);
    expect(fake.calls).toHaveLength(0);
  });
});

describe('hashIp key policy', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('refuses the dev fallback on any Vercel environment', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(() => hashIp('1.2.3.4', '')).toThrow();
    vi.stubEnv('VERCEL_ENV', '');
    expect(() => hashIp('1.2.3.4', '')).not.toThrow();
  });

  it('requires at least 32 characters in production', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(() => hashIp('1.2.3.4', 'short-secret')).toThrow();
    expect(() => hashIp('1.2.3.4', 's'.repeat(32))).not.toThrow();
  });

  it('masks emails', () => {
    expect(maskEmail('user@example.com')).toBe('u***@e***.com');
    expect(maskEmail('a@mail.example.co.uk')).toBe('a***@m***.uk');
    expect(maskEmail('weird')).toBe('***');
  });
});

describe('POST /api/v1/cli/device/approve', () => {
  it('403 cross origin, 401 unauthenticated, no DB work', async () => {
    expect(
      (await approve(json('/x', { userCode: 'ABCDEFGH' }, { origin: 'https://evil.com' }))).status,
    ).toBe(403);
    h.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await approve(json('/x', { userCode: 'ABCDEFGH' }))).status).toBe(401);
    expect(fake.calls).toHaveLength(0);
  });

  it('approves a pending unexpired code for the session user only', async () => {
    replies = () => ({ data: { id: 'dc' } });
    const res = await approve(json('/x', { userCode: 'abcd-efgh' }));
    expect(res.status).toBe(200);
    const [upd] = fake.ops('noesis_cli_device_codes', 'update');
    expect(upd?.values).toMatchObject({ status: 'approved', user_id: USER });
    expect(upd?.filters).toContainEqual(['eq:user_code', 'ABCDEFGH']);
    expect(upd?.filters).toContainEqual(['eq:status', 'pending']);
    expect(upd?.filters.some(([k]) => k === 'gt:expires_at')).toBe(true);
  });

  it('404 for unknown/expired code and for malformed code (no DB call)', async () => {
    replies = () => ({ data: null });
    expect((await approve(json('/x', { userCode: 'ABCDEFGH' }))).status).toBe(404);
    fake.calls.length = 0;
    expect((await approve(json('/x', { userCode: 'AAAA0000' }))).status).toBe(404);
    expect(fake.calls).toHaveLength(0);
  });

  it('429 after 20 attempts by one user', async () => {
    replies = () => ({ data: null });
    for (let i = 0; i < 20; i++) await approve(json('/x', { userCode: 'ABCDEFGH' }));
    expect((await approve(json('/x', { userCode: 'ABCDEFGH' }))).status).toBe(429);
  });
});

describe('POST /api/v1/cli/device/lookup and /deny', () => {
  it('lookup: origin and session are checked first, no DB work', async () => {
    expect(
      (await lookup(json('/x', { userCode: 'ABCDEFGH' }, { origin: 'https://evil.com' }))).status,
    ).toBe(403);
    h.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await lookup(json('/x', { userCode: 'ABCDEFGH' }))).status).toBe(401);
    expect(fake.calls).toHaveLength(0);
  });

  it('lookup returns server-derived context for a pending, unexpired code', async () => {
    replies = () => ({
      data: {
        created_at: new Date(Date.now() - 4 * 60_000 - 5000).toISOString(),
        ip_country: 'AU',
        client_name: 'noesis-lineage',
        client_version: '0.1.0',
        user_agent: 'ua/1',
      },
    });
    const res = await lookup(json('/x', { userCode: 'abcd-efgh' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      minutesAgo: 4,
      country: 'AU',
      clientName: 'noesis-lineage',
      clientVersion: '0.1.0',
      userAgent: 'ua/1',
    });
    const q = fake.calls[0];
    expect(q?.filters).toContainEqual(['eq:user_code', 'ABCDEFGH']);
    expect(q?.filters).toContainEqual(['eq:status', 'pending']);
    expect(q?.columns).not.toContain('ip_hash');
    expect(q?.columns).not.toContain('device_code_hash');
  });

  it('lookup 404 for an unknown code', async () => {
    replies = () => ({ data: null });
    expect((await lookup(json('/x', { userCode: 'ABCDEFGH' }))).status).toBe(404);
  });

  it('deny marks a pending code denied without binding a user', async () => {
    replies = () => ({ data: { id: 'dc' } });
    const res = await deny(json('/x', { userCode: 'ABCDEFGH' }));
    expect(res.status).toBe(200);
    const [upd] = fake.ops('noesis_cli_device_codes', 'update');
    expect(upd?.values).toEqual({ status: 'denied' });
    expect(upd?.filters).toContainEqual(['eq:status', 'pending']);
  });

  it('deny: 403 cross origin, 404 unknown, 401 unauthenticated', async () => {
    expect(
      (await deny(json('/x', { userCode: 'ABCDEFGH' }, { origin: 'https://evil.com' }))).status,
    ).toBe(403);
    replies = () => ({ data: null });
    expect((await deny(json('/x', { userCode: 'ABCDEFGH' }))).status).toBe(404);
    h.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await deny(json('/x', { userCode: 'ABCDEFGH' }))).status).toBe(401);
  });
});

describe('POST /api/v1/cli/device/token', () => {
  const poll = (code = DEVICE_CODE) => exchange(json('/x', { deviceCode: code }));
  const row = (over: Record<string, unknown> = {}) => ({
    id: 'dc-1',
    status: 'approved',
    user_id: USER,
    expires_at: new Date(Date.now() + 300_000).toISOString(),
    ...over,
  });

  it('400 validation on a short device code, before DB work', async () => {
    expect((await poll('short')).status).toBe(400);
    expect(fake.calls).toHaveLength(0);
  });

  it('authorization_pending while pending', async () => {
    replies = () => ({ data: row({ status: 'pending', user_id: null }) });
    const res = await poll();
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('authorization_pending');
    expect(fake.ops('noesis_cli_tokens', 'insert')).toHaveLength(0);
  });

  it('access_denied after the user denies; no token issued', async () => {
    replies = () => ({ data: row({ status: 'denied', user_id: null }) });
    const res = await poll();
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('access_denied');
    expect(fake.ops('noesis_cli_tokens', 'insert')).toHaveLength(0);
  });

  it('expired_token for unknown, consumed and past-expiry codes', async () => {
    replies = () => ({ data: null });
    expect((await (await poll()).json()).error.code).toBe('expired_token');
    replies = () => ({ data: row({ status: 'consumed' }) });
    expect((await (await poll()).json()).error.code).toBe('expired_token');
    replies = (c) =>
      c.op === 'select'
        ? { data: row({ expires_at: new Date(Date.now() - 1000).toISOString() }) }
        : {};
    expect((await (await poll()).json()).error.code).toBe('expired_token');
    expect(fake.ops('noesis_cli_tokens', 'insert')).toHaveLength(0);
    expect(fake.ops('noesis_cli_device_codes', 'update')[0]?.values).toEqual({ status: 'expired' });
  });

  it('approved: issues the token once, stores only its hash, marks consumed', async () => {
    replies = (c) => {
      if (c.table === 'noesis_users') return { data: { email: 'user@example.com' } };
      return c.op === 'insert' ? {} : c.op === 'update' ? { data: { id: 'dc-1' } } : { data: row() };
    };
    const res = await poll();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.token).toMatch(/^nlc_[A-Za-z0-9]{43}$/);
    expect(body.accountEmail).toBe('u***@e***.com');
    const [ins] = fake.ops('noesis_cli_tokens', 'insert');
    const stored = ins?.values as Record<string, unknown>;
    expect(stored).toMatchObject({
      user_id: USER,
      token_hash: sha256Hex(body.token),
      token_prefix: body.token.slice(0, 8),
      scopes: ['lineage:share'],
    });
    expect(JSON.stringify(stored)).not.toContain(body.token);
    const days = (new Date(stored.expires_at as string).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(89);
    expect(days).toBeLessThanOrEqual(90);
    const consume = fake.ops('noesis_cli_device_codes', 'update')[0];
    expect(consume?.values).toEqual({ status: 'consumed' });
    expect(consume?.filters).toContainEqual(['eq:status', 'approved']);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(body.token);
  });

  it('names the token from the sanitised device context', async () => {
    replies = (c) => {
      if (c.table === 'noesis_users') return { data: { email: 'user@example.com' } };
      return c.op === 'insert'
        ? {}
        : c.op === 'update'
          ? { data: { id: 'dc-1' } }
          : {
              data: row({
                client_name: 'noesis-lineage',
                client_version: '0.1.0rc1<script>',
                ip_country: 'IN',
              }),
            };
    };
    expect((await poll()).status).toBe(200);
    const [ins] = fake.ops('noesis_cli_tokens', 'insert');
    const name = (ins?.values as { name: string }).name;
    expect(name).toBe(`noesis-lineage 0.1.0rc1script · IN · ${new Date().toISOString().slice(0, 10)}`);
    expect(name.length).toBeLessThanOrEqual(100);
  });

  it('does not consume the approval if the account email cannot be resolved', async () => {
    replies = (c) => (c.table === 'noesis_users' ? { data: null, error: { message: 'x' } } : { data: row() });
    expect((await poll()).status).toBe(500);
    expect(fake.ops('noesis_cli_device_codes', 'update')).toHaveLength(0);
    expect(fake.ops('noesis_cli_tokens', 'insert')).toHaveLength(0);
  });

  it('lost race (consume matches no row) issues no token', async () => {
    replies = (c) => {
      if (c.table === 'noesis_users') return { data: { email: 'user@example.com' } };
      return c.op === 'update' ? { data: null } : { data: row() };
    };
    const res = await poll();
    expect((await res.json()).error.code).toBe('expired_token');
    expect(fake.ops('noesis_cli_tokens', 'insert')).toHaveLength(0);
  });

  it('restores approval if token insert fails', async () => {
    replies = (c) => {
      if (c.table === 'noesis_users') return { data: { email: 'user@example.com' } };
      if (c.table === 'noesis_cli_tokens') return { error: { code: 'XX000' } };
      return c.op === 'update' ? { data: { id: 'dc-1' } } : { data: row() };
    };
    expect((await poll()).status).toBe(500);
    const updates = fake.ops('noesis_cli_device_codes', 'update');
    expect(updates.at(-1)?.values).toEqual({ status: 'approved' });
  });
});

describe('CLI token management', () => {
  const del = (id = TOKEN_ID, headers: Record<string, string> = {}) =>
    revoke(
      new Request(`https://app.example.com/api/v1/cli/tokens/${id}`, { method: 'DELETE', headers }),
      { params: Promise.resolve({ id }) },
    );

  it('list: 401 without session; scoped to the user; no hash in output', async () => {
    replies = () => ({
      data: [
        {
          id: TOKEN_ID,
          name: 'Noesis CLI',
          token_prefix: 'nlc_abcd',
          scopes: ['lineage:share'],
          created_at: '2026-12-01T00:00:00+00:00',
          last_used_at: null,
          expires_at: '2027-03-01T00:00:00+00:00',
          revoked_at: null,
        },
      ],
    });
    const ok = await listTokens(new Request('https://app.example.com/api/v1/cli/tokens'));
    expect(ok.status).toBe(200);
    expect(JSON.stringify(await ok.json())).not.toContain('token_hash');
    expect(fake.calls[0]?.columns).not.toContain('token_hash');
    expect(fake.calls[0]?.filters).toContainEqual(['eq:user_id', USER]);
    h.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect(
      (await listTokens(new Request('https://app.example.com/api/v1/cli/tokens'))).status,
    ).toBe(401);
  });

  it('revoke is owner-scoped; another user token is 404', async () => {
    replies = () => ({ data: null });
    const res = await del();
    expect(res.status).toBe(404);
    const [upd] = fake.ops('noesis_cli_tokens', 'update');
    expect(upd?.filters).toContainEqual(['eq:user_id', USER]);
    expect(upd?.filters).not.toContainEqual(['eq:user_id', OTHER]);
  });

  it('revoke 200, 403 cross origin, 400 bad id', async () => {
    replies = () => ({ data: { id: TOKEN_ID } });
    expect((await del()).status).toBe(200);
    expect((await del(TOKEN_ID, { origin: 'https://evil.com' })).status).toBe(403);
    expect((await del('nope')).status).toBe(400);
  });

  it('a CLI bearer token cannot list or revoke other tokens', async () => {
    const res = await listTokens(
      new Request('https://app.example.com/api/v1/cli/tokens', {
        headers: { authorization: `Bearer nlc_${'a'.repeat(43)}` },
      }),
    );
    expect(res.status).toBe(401);
    expect(fake.calls).toHaveLength(0);
  });

  const validTokenRow = (over: Record<string, unknown> = {}) => ({
    id: TOKEN_ID,
    user_id: USER,
    scopes: ['lineage:share'],
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    revoked_at: null,
    ...over,
  });
  const delCurrent = (headers: Record<string, string>) =>
    revokeCurrent(
      new Request('https://app.example.com/api/v1/cli/tokens/current', {
        method: 'DELETE',
        headers,
      }),
    );

  it('DELETE /tokens/current revokes exactly the bearer token and returns 204', async () => {
    replies = (c) =>
      c.table === 'noesis_cli_tokens' && c.op === 'select' ? { data: validTokenRow() } : {};
    const res = await delCurrent({ authorization: `Bearer nlc_${'c'.repeat(43)}` });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const revokes = fake
      .ops('noesis_cli_tokens', 'update')
      .filter((u) => 'revoked_at' in (u.values as object));
    expect(revokes).toHaveLength(1);
    expect(revokes[0]?.filters).toContainEqual(['eq:id', TOKEN_ID]);
    expect(revokes[0]?.filters).toContainEqual(['eq:user_id', USER]);
  });

  it('DELETE /tokens/current rejects missing, session-only and already revoked tokens', async () => {
    expect((await delCurrent({})).status).toBe(401);
    expect(h.getUser).not.toHaveBeenCalled();
    replies = () => ({ data: validTokenRow({ revoked_at: new Date().toISOString() }) });
    expect((await delCurrent({ authorization: `Bearer nlc_${'c'.repeat(43)}` })).status).toBe(401);
    expect(fake.ops('noesis_cli_tokens', 'update')).toHaveLength(0);
  });
});

describe('device start verificationUri follows the mounting app', () => {
  beforeEach(() => {
    vi.stubEnv('IP_HASH_SECRET', 'test-ip-secret');
    replies = (c) => (c.op === 'select' ? { count: 0 } : {});
  });
  afterEach(() => vi.unstubAllEnvs());

  const uriFor = async (publicBaseUrl: () => string | undefined) => {
    const res = await createLineageApi({ publicBaseUrl }).cliDevice.POST(startReq());
    expect(res.status).toBe(201);
    return ((await res.json()) as { verificationUri: string }).verificationUri;
  };

  it('apps/web mount uses the web app URL (old CLIs require this prefix)', async () => {
    expect(await uriFor(() => 'https://app.usenoesis.dev')).toBe('https://app.usenoesis.dev/cli/device');
  });

  it('apps/lineage mount uses the lineage app URL', async () => {
    expect(await uriFor(() => 'https://lineage.usenoesis.dev/')).toBe(
      'https://lineage.usenoesis.dev/cli/device',
    );
  });

  it('falls back to the request origin when unset or invalid', async () => {
    expect(await uriFor(() => undefined)).toBe('https://app.example.com/cli/device');
    expect(await uriFor(() => 'not a url')).toBe('https://app.example.com/cli/device');
  });
});
