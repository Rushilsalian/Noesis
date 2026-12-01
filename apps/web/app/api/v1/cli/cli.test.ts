import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OTHER,
  USER,
  makeFakeService,
  type Call,
  type Reply,
} from '../../../../lib/server/lineage/test-fakes';
import { resetRateLimits } from '../../../../lib/server/lineage/rate-limit';
import { sha256Hex } from '../../../../lib/server/lineage/generators';

const h = vi.hoisted(() => ({ service: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));
vi.mock('@noesis/db/server', () => ({
  createServerSupabase: async () => ({ auth: { getUser: h.getUser } }),
}));

import { POST as start } from './device/route';
import { POST as approve } from './device/approve/route';
import { POST as exchange } from './device/token/route';
import { GET as listTokens } from './tokens/route';
import { DELETE as revoke } from './tokens/[id]/route';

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

describe('POST /api/v1/cli/device (start)', () => {
  it('201 returns codes, stores only hashes, verification URI from request origin', async () => {
    replies = (c) => (c.op === 'select' ? { count: 0 } : {});
    const res = await start(
      new Request('https://app.example.com/api/v1/cli/device', {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.9' },
      }),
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
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain('203.0.113.9');
  });

  it('retries on a user_code unique violation', async () => {
    let inserts = 0;
    replies = (c) => {
      if (c.op === 'insert') return inserts++ < 2 ? { error: { code: '23505' } } : {};
      return { count: 0 };
    };
    const res = await start(new Request('https://app.example.com/api/v1/cli/device', { method: 'POST' }));
    expect(res.status).toBe(201);
    expect(fake.ops('noesis_cli_device_codes', 'insert')).toHaveLength(3);
  });

  it('429 after 10 starts from the same IP; other IPs unaffected', async () => {
    replies = (c) => (c.op === 'select' ? { count: 0 } : {});
    const mk = (ip: string) =>
      start(
        new Request('https://app.example.com/api/v1/cli/device', {
          method: 'POST',
          headers: { 'x-forwarded-for': ip },
        }),
      );
    for (let i = 0; i < 10; i++) expect((await mk('198.51.100.1')).status).toBe(201);
    const limited = await mk('198.51.100.1');
    expect(limited.status).toBe(429);
    expect((await limited.json()).error.code).toBe('rate_limited');
    expect((await mk('198.51.100.2')).status).toBe(201);
  });

  it('429 when the global pending cap is reached', async () => {
    replies = (c) => (c.op === 'select' ? { count: 2000 } : {});
    const res = await start(new Request('https://app.example.com/api/v1/cli/device', { method: 'POST' }));
    expect(res.status).toBe(429);
    expect(fake.ops('noesis_cli_device_codes', 'insert')).toHaveLength(0);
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

  it('429 after 10 attempts by one user', async () => {
    replies = () => ({ data: null });
    for (let i = 0; i < 10; i++) await approve(json('/x', { userCode: 'ABCDEFGH' }));
    expect((await approve(json('/x', { userCode: 'ABCDEFGH' }))).status).toBe(429);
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

  it('expired_token for unknown, consumed and past-expiry codes', async () => {
    replies = () => ({ data: null });
    expect((await (await poll()).json()).error.code).toBe('expired_token');
    replies = () => ({ data: row({ status: 'consumed' }) });
    expect((await (await poll()).json()).error.code).toBe('expired_token');
    replies = (c) =>
      c.op === 'select' ? { data: row({ expires_at: new Date(Date.now() - 1000).toISOString() }) } : {};
    expect((await (await poll()).json()).error.code).toBe('expired_token');
    expect(fake.ops('noesis_cli_tokens', 'insert')).toHaveLength(0);
    expect(fake.ops('noesis_cli_device_codes', 'update')[0]?.values).toEqual({ status: 'expired' });
  });

  it('approved: issues the token once, stores only its hash, marks consumed', async () => {
    replies = (c) => (c.op === 'insert' ? {} : c.op === 'update' ? { data: { id: 'dc-1' } } : { data: row() });
    const res = await poll();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.token).toMatch(/^nlc_[A-Za-z0-9]{43}$/);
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

  it('lost race (consume matches no row) issues no token', async () => {
    replies = (c) => (c.op === 'update' ? { data: null } : { data: row() });
    const res = await poll();
    expect((await res.json()).error.code).toBe('expired_token');
    expect(fake.ops('noesis_cli_tokens', 'insert')).toHaveLength(0);
  });

  it('restores approval if token insert fails', async () => {
    replies = (c) => {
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
    revoke(new Request(`https://app.example.com/api/v1/cli/tokens/${id}`, { method: 'DELETE', headers }), {
      params: Promise.resolve({ id }),
    });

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
    expect((await listTokens(new Request('https://app.example.com/api/v1/cli/tokens'))).status).toBe(401);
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

  it('a CLI bearer token cannot manage tokens', async () => {
    const res = await listTokens(
      new Request('https://app.example.com/api/v1/cli/tokens', {
        headers: { authorization: `Bearer nlc_${'a'.repeat(43)}` },
      }),
    );
    expect(res.status).toBe(401);
    expect(fake.calls).toHaveLength(0);
  });
});
