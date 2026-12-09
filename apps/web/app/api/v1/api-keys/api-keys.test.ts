import { beforeEach, describe, expect, it, vi } from 'vitest';
import { API_KEY_REGEX } from '@noesis/shared';
import { USER, makeFakeService, type Call, type Reply } from '../../../../lib/server/lineage/test-fakes';
import { hashApiKey } from '../../../../lib/server/api-keys/keys';

const h = vi.hoisted(() => ({ client: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.client }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { GET, POST } from './route';
import { POST as REVOKE } from './[id]/revoke/route';
import { GET as ORIGINS_GET, POST as ORIGINS_POST } from '../embed-origins/route';
import { DELETE as ORIGIN_DELETE } from '../embed-origins/[id]/route';

const WS = '44444444-4444-4444-8444-444444444444';
const OTHER_WS = '66666666-6666-4666-8666-666666666666';
const KEY_ID = '55555555-5555-4555-8555-555555555555';
const ORIGIN_ID = '77777777-7777-4777-8777-777777777777';
const BASE = 'https://app.example.com';

function keyRow(over: Record<string, unknown> = {}) {
  return {
    id: KEY_ID,
    workspace_id: WS,
    name: 'Prod',
    key_prefix: 'nk_abcdefgh',
    scopes: ['embed:mint'],
    created_at: '2026-12-02T00:00:00+00:00',
    created_by: USER,
    last_used_at: null,
    revoked_at: null,
    ...over,
  };
}
const originRow = (over: Record<string, unknown> = {}) => ({
  id: ORIGIN_ID,
  workspace_id: WS,
  origin: 'https://x.com',
  created_at: '2026-12-02T00:00:00+00:00',
  created_by: USER,
  ...over,
});

function req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
const params = (id: string) => ({ params: Promise.resolve({ id }) });

let memberships: Record<string, string>; // workspace id -> role of USER
let keyRows: Record<string, unknown>[];
let insertError: Reply['error'];
let auditError: Reply['error'];
let fake: ReturnType<typeof makeFakeService>;

function replies(c: Call): Reply {
  if (c.table === 'noesis_audit_log' && auditError) return { error: auditError };
  if (c.table === 'noesis_workspace_members') {
    const ws = c.filters.find(([k]) => k === 'eq:workspace_id')?.[1] as string;
    const role = memberships[ws];
    return { data: role ? { role } : null };
  }
  if (c.table === 'noesis_api_keys') {
    if (c.op === 'insert') return insertError ? { error: insertError } : { data: keyRow({ ...(c.values as object) }) };
    if (c.op === 'update') return { data: keyRow({ ...(c.values as object) }) };
    const id = c.filters.find(([k]) => k === 'eq:id')?.[1];
    return id ? { data: keyRows.find((r) => r.id === id) ?? null } : { data: keyRows };
  }
  if (c.table === 'noesis_embed_origins') {
    if (c.op === 'insert') return insertError ? { error: insertError } : { data: originRow({ ...(c.values as object) }) };
    if (c.op === 'delete') return {};
    const id = c.filters.find(([k]) => k === 'eq:id')?.[1];
    return id ? { data: id === ORIGIN_ID ? originRow() : null } : { data: [originRow()] };
  }
  return {};
}
const ops = (t: string, op: Call['op']) => fake.calls.filter((c) => c.table === t && c.op === op);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  memberships = { [WS]: 'admin' };
  keyRows = [keyRow()];
  insertError = null;
  auditError = null;
  fake = makeFakeService(replies);
  h.client = fake.client;
});

describe('POST /api/v1/api-keys', () => {
  it('creates a key: plaintext once, hash stored, session user as creator, default scope', async () => {
    const res = await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'Prod' }));
    expect(res.status).toBe(201);
    const json = (await res.json()) as { plaintext: string; key: Record<string, unknown> };
    expect(json.plaintext).toMatch(API_KEY_REGEX);
    expect(JSON.stringify(json.key)).not.toContain('key_hash');
    const ins = ops('noesis_api_keys', 'insert')[0]!.values as Record<string, unknown>;
    expect(ins.key_hash).toBe(hashApiKey(json.plaintext));
    expect(ins.key_prefix).toBe(json.plaintext.slice(0, 11));
    expect(ins.scopes).toEqual(['embed:mint']);
    expect(ins.created_by).toBe(USER);
    expect(JSON.stringify(ops('noesis_audit_log', 'insert'))).not.toContain(json.plaintext);
    expect(ops('noesis_audit_log', 'insert')[0]!.values).toMatchObject({ action: 'api_key.create' });
  });

  it('rejects created_by / scopes in the body (strict) and bad input', async () => {
    for (const extra of [{ createdBy: OTHER_WS }, { created_by: OTHER_WS }, { scopes: ['x'] }]) {
      const res = await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'a', ...extra }));
      expect(res.status).toBe(400);
    }
    expect((await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: '' }))).status).toBe(400);
    expect(ops('noesis_api_keys', 'insert')).toHaveLength(0);
  });

  it('401 unauthenticated, 403 cross-origin, before any db work', async () => {
    h.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'a' }))).status).toBe(401);
    expect(
      (await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'a' }, { origin: 'https://evil.com' }))).status,
    ).toBe(403);
    expect(fake.calls).toHaveLength(0);
  });

  it.each(['editor', 'viewer'])('403 for %s, nothing written', async (role) => {
    memberships = { [WS]: role };
    expect((await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'a' }))).status).toBe(403);
    expect(ops('noesis_api_keys', 'insert')).toHaveLength(0);
  });

  it('owner is allowed; non-member and wrong workspace get 404', async () => {
    memberships = { [WS]: 'owner' };
    expect((await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'a' }))).status).toBe(201);
    expect((await POST(req('POST', '/api/v1/api-keys', { workspaceId: OTHER_WS, name: 'a' }))).status).toBe(404);
    memberships = {};
    expect((await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'a' }))).status).toBe(404);
  });

  it('maps the 20-key cap to a typed 409', async () => {
    insertError = { code: '23514', message: 'noesis_api_keys_active_cap: workspace already has 20 active API keys' };
    const res = await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'a' }));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('workspace_limit');
  });
});

describe('GET /api/v1/api-keys', () => {
  it('lists summaries without the hash column', async () => {
    const res = await GET(req('GET', `/api/v1/api-keys?workspaceId=${WS}`));
    expect(res.status).toBe(200);
    expect(JSON.stringify(await res.json())).not.toContain('hash');
    expect(String(fake.calls.find((c) => c.table === 'noesis_api_keys')?.columns)).not.toContain('key_hash');
  });
  it('403 non-admin, 404 non-member / other workspace, 400 bad id', async () => {
    memberships = { [WS]: 'editor' };
    expect((await GET(req('GET', `/api/v1/api-keys?workspaceId=${WS}`))).status).toBe(403);
    expect((await GET(req('GET', `/api/v1/api-keys?workspaceId=${OTHER_WS}`))).status).toBe(404);
    expect((await GET(req('GET', '/api/v1/api-keys?workspaceId=nope'))).status).toBe(400);
    expect(ops('noesis_api_keys', 'select')).toHaveLength(0);
  });
});

describe('POST /api/v1/api-keys/:id/revoke', () => {
  it('revokes with revoked_by from the session and audits the prefix', async () => {
    const res = await REVOKE(req('POST', `/api/v1/api-keys/${KEY_ID}/revoke`), params(KEY_ID));
    expect(res.status).toBe(200);
    const upd = ops('noesis_api_keys', 'update')[0]!;
    expect(upd.values).toMatchObject({ revoked_by: USER });
    expect(typeof (upd.values as { revoked_at: unknown }).revoked_at).toBe('string');
    expect(ops('noesis_audit_log', 'insert')[0]!.values).toMatchObject({
      action: 'api_key.revoke',
      metadata: { prefix: 'nk_abcdefgh' },
    });
  });
  it('404 for non-member and missing key, 403 for editor, 400 bad id, no update', async () => {
    memberships = {};
    expect((await REVOKE(req('POST', `/api/v1/api-keys/${KEY_ID}/revoke`), params(KEY_ID))).status).toBe(404);
    memberships = { [WS]: 'editor' };
    expect((await REVOKE(req('POST', `/api/v1/api-keys/${KEY_ID}/revoke`), params(KEY_ID))).status).toBe(403);
    memberships = { [WS]: 'admin' };
    expect((await REVOKE(req('POST', `/api/v1/api-keys/${OTHER_WS}/revoke`), params(OTHER_WS))).status).toBe(404);
    expect((await REVOKE(req('POST', '/api/v1/api-keys/x/revoke'), params('x'))).status).toBe(400);
    expect(ops('noesis_api_keys', 'update')).toHaveLength(0);
  });
  it('is idempotent for an already revoked key', async () => {
    keyRows = [keyRow({ revoked_at: '2026-12-01T00:00:00+00:00' })];
    expect((await REVOKE(req('POST', `/api/v1/api-keys/${KEY_ID}/revoke`), params(KEY_ID))).status).toBe(200);
    expect(ops('noesis_api_keys', 'update')).toHaveLength(0);
  });
});

describe('embed origins routes', () => {
  it('stores the normalised origin and audits it', async () => {
    const res = await ORIGINS_POST(req('POST', '/api/v1/embed-origins', { workspaceId: WS, origin: 'HTTPS://X.com:443/' }));
    expect(res.status).toBe(201);
    expect(ops('noesis_embed_origins', 'insert')[0]!.values).toMatchObject({
      workspace_id: WS,
      origin: 'https://x.com',
      created_by: USER,
    });
  });
  it.each(['https://*.x.com', 'http://example.com', 'https://x.com/a', 'https://x.com:99999', 'https://u@x.com'])(
    '400 for %s',
    async (origin) => {
      const res = await ORIGINS_POST(req('POST', '/api/v1/embed-origins', { workspaceId: WS, origin }));
      expect(res.status).toBe(400);
      expect(ops('noesis_embed_origins', 'insert')).toHaveLength(0);
    },
  );
  it('allows http localhost', async () => {
    const res = await ORIGINS_POST(req('POST', '/api/v1/embed-origins', { workspaceId: WS, origin: 'http://localhost:3000' }));
    expect(res.status).toBe(201);
  });
  it('maps unique violation and the 20-origin cap to typed 409s', async () => {
    insertError = { code: '23505', message: 'duplicate key' };
    const dup = await ORIGINS_POST(req('POST', '/api/v1/embed-origins', { workspaceId: WS, origin: 'https://x.com' }));
    expect(dup.status).toBe(409);
    insertError = { code: '23514', message: 'noesis_embed_origins_cap: workspace already has 20 allowed origins' };
    const cap = await ORIGINS_POST(req('POST', '/api/v1/embed-origins', { workspaceId: WS, origin: 'https://y.com' }));
    expect(cap.status).toBe(409);
    expect(((await cap.json()) as { error: { code: string } }).error.code).toBe('workspace_limit');
  });
  it('auth: 403 editor, 404 non-member / wrong workspace, for list, create and delete', async () => {
    memberships = { [WS]: 'editor' };
    expect((await ORIGINS_GET(req('GET', `/api/v1/embed-origins?workspaceId=${WS}`))).status).toBe(403);
    expect((await ORIGINS_POST(req('POST', '/api/v1/embed-origins', { workspaceId: WS, origin: 'https://x.com' }))).status).toBe(403);
    expect((await ORIGIN_DELETE(req('DELETE', `/api/v1/embed-origins/${ORIGIN_ID}`), params(ORIGIN_ID))).status).toBe(403);
    memberships = { [OTHER_WS]: 'admin' };
    expect((await ORIGINS_GET(req('GET', `/api/v1/embed-origins?workspaceId=${WS}`))).status).toBe(404);
    expect((await ORIGIN_DELETE(req('DELETE', `/api/v1/embed-origins/${ORIGIN_ID}`), params(ORIGIN_ID))).status).toBe(404);
    expect(ops('noesis_embed_origins', 'insert')).toHaveLength(0);
    expect(ops('noesis_embed_origins', 'delete')).toHaveLength(0);
  });
  it('lists and deletes for an admin (204)', async () => {
    expect((await ORIGINS_GET(req('GET', `/api/v1/embed-origins?workspaceId=${WS}`))).status).toBe(200);
    const del = await ORIGIN_DELETE(req('DELETE', `/api/v1/embed-origins/${ORIGIN_ID}`), params(ORIGIN_ID));
    expect(del.status).toBe(204);
    expect(ops('noesis_embed_origins', 'delete')).toHaveLength(1);
  });
});

describe('audit failures', () => {
  it('a failed audit insert (returned, not thrown) is logged as audit_failed without secrets and does not fail the request', async () => {
    auditError = { code: '42501', message: 'secret detail' };
    const res = await POST(req('POST', '/api/v1/api-keys', { workspaceId: WS, name: 'Prod' }));
    expect(res.status).toBe(201);
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain('audit_failed');
    expect(logged).not.toContain('secret detail');
    expect(logged).not.toContain('nk_');
  });
});
