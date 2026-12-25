import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLI_TOKEN,
  REPORT_ID,
  USER,
  makeFakeService,
  type Call,
  type Reply,
} from '../test-fakes';
import { sha256Hex } from '../generators';

const h = vi.hoisted(() => ({ service: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));

import { createReportHandlers, createReportsHandlers } from '.';
const { GET, POST } = createReportsHandlers();
const { DELETE, PATCH } = createReportHandlers();

const valid = {
  title: 'Legacy DB',
  visibility: 'unlisted',
  sizeBytes: 1234,
  sha256: 'a'.repeat(64),
  schemaVersion: 1,
  objectCount: 42,
};

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://app.example.com/api/v1/lineage/reports', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeService>;

function setup() {
  fake = makeFakeService((c) => replies(c));
  h.service = fake.client;
  fake.storage.createSignedUploadUrl.mockResolvedValue({
    data: { signedUrl: 'https://x.supabase.co/storage/v1/object/upload/sign/noesis-lineage/p?token=t', token: 't', path: 'p' },
    error: null,
  });
  fake.storage.remove.mockResolvedValue({ data: [], error: null });
  fake.rpc.mockResolvedValue({ data: REPORT_ID, error: null });
  fake.storage.list.mockResolvedValue({ data: [], error: null });
}

const futureIso = () => new Date(Date.now() + 86_400_000).toISOString();
const tokenRow = (over: Record<string, unknown> = {}) => ({
  id: 'tok-1',
  user_id: USER,
  scopes: ['lineage:share'],
  expires_at: futureIso(),
  revoked_at: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  replies = (c) => {
    if (c.table === 'noesis_lineage_reports' && c.op === 'select') return { count: 0 };
    return {};
  };
  setup();
});

describe('POST /api/v1/lineage/reports', () => {
  it('403 on cross origin before any auth or DB work', async () => {
    const res = await POST(post(valid, { origin: 'https://evil.com' }));
    expect(res.status).toBe(403);
    expect(h.getUser).not.toHaveBeenCalled();
    expect(fake.calls).toHaveLength(0);
  });

  it('401 unauthenticated before body validation or DB work', async () => {
    h.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'x' } });
    const res = await POST(post({ nonsense: true }));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('unauthenticated');
    expect(fake.calls).toHaveLength(0);
  });

  it('400 on invalid body after auth', async () => {
    const res = await POST(post({ ...valid, sizeBytes: 99_999_999 }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('validation_failed');
    expect(fake.calls).toHaveLength(0);
  });

  it('201 reserves via the database function only (no direct insert or count queries)', async () => {
    const res = await POST(post(valid));
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body.slug).toMatch(/^[A-Za-z0-9]{22}$/);
    expect(body.uploadToken).toBe('t');
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    const [name, args] = fake.rpc.mock.calls[0] as [string, Record<string, unknown>];
    expect(name).toBe('noesis_lineage_reserve_report');
    expect(args).toMatchObject({
      p_owner: USER,
      p_id: body.id,
      p_slug: body.slug,
      p_title: 'Legacy DB',
      p_visibility: 'unlisted',
      p_size: 1234,
      p_sha256: 'a'.repeat(64),
      p_object_count: 42,
    });
    expect(fake.calls).toHaveLength(0);
    expect(fake.storage.createSignedUploadUrl).toHaveBeenCalledWith(`reports/${USER}/${body.id}.json`);
  });

  it('maps NL001 to 429 report_limit and NL002 to 429 rate_limited without echoing DB text', async () => {
    fake.rpc.mockResolvedValue({ data: null, error: { code: 'NL001', message: 'report_limit secret-detail' } });
    const a = await POST(post(valid));
    expect(a.status).toBe(429);
    expect((await a.clone().json()).error.code).toBe('report_limit');
    expect(await a.text()).not.toContain('secret-detail');
    fake.rpc.mockResolvedValue({ data: null, error: { code: 'NL002', message: 'rate_limited secret-detail' } });
    const b = await POST(post(valid));
    expect(b.status).toBe(429);
    expect((await b.clone().json()).error.code).toBe('rate_limited');
    expect(await b.text()).not.toContain('secret-detail');
    expect(fake.storage.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('other database errors are a generic 500', async () => {
    fake.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'relation secret' } });
    const res = await POST(post(valid));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('secret');
  });

  it('10 creates, 10 deletes, then the 11th create is still 429', async () => {
    let events = 0;
    fake.rpc.mockImplementation(async () => {
      if (events >= 10) return { data: null, error: { code: 'NL002', message: 'rate_limited' } };
      events++;
      return { data: REPORT_ID, error: null };
    });
    const ownerRow = {
      id: REPORT_ID,
      title: 'T',
      visibility: 'private',
      share_slug: 'aB3dE5gH7jK9mN1pQ3sT5u',
      object_count: 1,
      schema_version: 1,
      created_at: '2026-12-01T00:00:00+00:00',
      owner_id: USER,
      storage_path: `reports/${USER}/${REPORT_ID}.json`,
      status: 'ready',
      size_bytes: 10,
      sha256: 'a'.repeat(64),
    };
    replies = () => ({ data: ownerRow });
    for (let i = 0; i < 10; i++) expect((await POST(post(valid))).status).toBe(201);
    for (let i = 0; i < 10; i++) {
      const res = await DELETE(
        new Request(`https://app.example.com/api/v1/lineage/reports/${REPORT_ID}`, { method: 'DELETE' }),
        { params: Promise.resolve({ id: REPORT_ID }) },
      );
      expect(res.status).toBe(200);
    }
    const eleventh = await POST(post(valid));
    expect(eleventh.status).toBe(429);
    expect((await eleventh.json()).error.code).toBe('rate_limited');
  });

  it('retries with a fresh id and slug on a unique violation (23505)', async () => {
    fake.rpc
      .mockResolvedValueOnce({ data: null, error: { code: '23505' } })
      .mockResolvedValue({ data: REPORT_ID, error: null });
    const res = await POST(post(valid));
    expect(res.status).toBe(201);
    expect(fake.rpc).toHaveBeenCalledTimes(2);
    const [a, b] = fake.rpc.mock.calls.map((c) => c[1] as Record<string, string>);
    expect(a?.p_slug).not.toBe(b?.p_slug);
  });

  it('rolls back the row if the signed upload URL fails', async () => {
    fake.storage.createSignedUploadUrl.mockResolvedValue({ data: null, error: { message: 'nope' } });
    const res = await POST(post(valid));
    expect(res.status).toBe(500);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(1);
  });

  it('accepts a CLI bearer token, uses its user and skips the Origin check', async () => {
    replies = (c) =>
      c.table === 'noesis_cli_tokens' && c.op === 'select' ? { data: tokenRow() } : {};
    const res = await POST(post(valid, { authorization: `Bearer ${CLI_TOKEN}`, origin: 'https://evil.com' }));
    expect(res.status).toBe(201);
    expect(h.getUser).not.toHaveBeenCalled();
    const lookup = fake.calls.find((c) => c.table === 'noesis_cli_tokens' && c.op === 'select');
    expect(lookup?.filters).toContainEqual(['eq:token_hash', sha256Hex(CLI_TOKEN)]);
    const touched = fake.ops('noesis_cli_tokens', 'update');
    expect(touched).toHaveLength(1);
    expect(touched[0]?.values).toHaveProperty('last_used_at');
    expect((fake.rpc.mock.calls[0]?.[1] as { p_owner: string }).p_owner).toBe(USER);
  });

  it.each([
    ['expired', { expires_at: new Date(Date.now() - 1000).toISOString() }],
    ['revoked', { revoked_at: new Date().toISOString() }],
    ['wrong scope', { scopes: [] }],
  ])('401 on %s CLI token and never touches reports', async (_n, over) => {
    replies = (c) =>
      c.table === 'noesis_cli_tokens' && c.op === 'select' ? { data: tokenRow(over) } : {};
    const res = await POST(post(valid, { authorization: `Bearer ${CLI_TOKEN}` }));
    expect(res.status).toBe(401);
    expect(fake.calls.every((c) => c.table === 'noesis_cli_tokens')).toBe(true);
    expect(fake.ops('noesis_cli_tokens', 'update')).toHaveLength(0);
  });

  it('401 on unknown token and on malformed bearer (no cookie fallback)', async () => {
    replies = () => ({ data: null });
    expect((await POST(post(valid, { authorization: `Bearer ${CLI_TOKEN}` }))).status).toBe(401);
    expect((await POST(post(valid, { authorization: 'Bearer abc' }))).status).toBe(401);
    expect(h.getUser).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/lineage/reports', () => {
  it('401 without auth', async () => {
    h.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await GET(new Request('https://app.example.com/api/v1/lineage/reports'));
    expect(res.status).toBe(401);
  });

  it('lists only own reports with explicit columns', async () => {
    replies = () => ({
      data: [
        {
          id: REPORT_ID,
          title: 'T',
          visibility: 'private',
          share_slug: 'aB3dE5gH7jK9mN1pQ3sT5u',
          object_count: 3,
          schema_version: 1,
          created_at: '2026-12-01T00:00:00+00:00',
        },
      ],
    });
    const res = await GET(new Request('https://app.example.com/api/v1/lineage/reports'));
    expect(res.status).toBe(200);
    expect((await res.json()).reports).toHaveLength(1);
    const q = fake.calls[0];
    expect(q?.columns).not.toBe('*');
    expect(q?.columns).not.toContain('storage_path');
    expect(q?.filters).toContainEqual(['eq:owner_id', USER]);
  });
});

const ORPHAN = '00000000-0000-4000-8000-0000000000a1';
const KNOWN = '00000000-0000-4000-8000-0000000000a2';
const YOUNG_ID = '00000000-0000-4000-8000-0000000000a3';

describe('PATCH / DELETE /api/v1/lineage/reports/:id', () => {
  const ctx = { params: Promise.resolve({ id: REPORT_ID }) };
  const patch = (body: unknown, headers: Record<string, string> = {}) =>
    PATCH(
      new Request(`https://app.example.com/api/v1/lineage/reports/${REPORT_ID}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      }),
      ctx,
    );
  const del = () =>
    DELETE(
      new Request(`https://app.example.com/api/v1/lineage/reports/${REPORT_ID}`, { method: 'DELETE' }),
      ctx,
    );
  const ownerRow = {
    id: REPORT_ID,
    title: 'T',
    visibility: 'private',
    share_slug: 'aB3dE5gH7jK9mN1pQ3sT5u',
    object_count: 3,
    schema_version: 1,
    created_at: '2026-12-01T00:00:00+00:00',
    owner_id: USER,
    storage_path: `reports/${USER}/${REPORT_ID}.json`,
    status: 'ready',
    size_bytes: 10,
    sha256: 'a'.repeat(64),
  };

  it('404 (not 403) when the report is not owned by the caller', async () => {
    replies = () => ({ data: null });
    expect((await patch({ title: 'x' })).status).toBe(404);
    expect((await del()).status).toBe(404);
    const lookups = fake.calls.filter((c) => c.op === 'select');
    for (const l of lookups) expect(l.filters).toContainEqual(['eq:owner_id', USER]);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(0);
    expect(fake.storage.remove).not.toHaveBeenCalled();
  });

  it('400 on empty patch and on a non-uuid id; 403 on cross origin', async () => {
    replies = () => ({ data: ownerRow });
    expect((await patch({})).status).toBe(400);
    const bad = await PATCH(
      new Request('https://app.example.com/x', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: '{"title":"a"}',
      }),
      { params: Promise.resolve({ id: 'nope' }) },
    );
    expect(bad.status).toBe(400);
    expect((await patch({ title: 'a' }, { origin: 'https://evil.com' })).status).toBe(403);
  });

  it('patch updates only title/visibility scoped to the owner', async () => {
    replies = () => ({ data: ownerRow });
    const res = await patch({ visibility: 'public' });
    expect(res.status).toBe(200);
    const [upd] = fake.ops('noesis_lineage_reports', 'update');
    expect(upd?.values).toEqual({ visibility: 'public' });
    expect(upd?.filters).toContainEqual(['eq:owner_id', USER]);
  });

  it('delete removes the object, then the row', async () => {
    replies = () => ({ data: ownerRow });
    const order: string[] = [];
    fake.storage.remove.mockImplementation(async () => {
      order.push('object');
      return { data: [], error: null };
    });
    const base = replies;
    replies = (c) => {
      if (c.op === 'delete') order.push('row');
      return base(c);
    };
    const res = await del();
    expect(res.status).toBe(200);
    expect(order).toEqual(['object', 'row']);
    expect(fake.storage.remove).toHaveBeenCalledWith([ownerRow.storage_path]);
  });

  it('delete also sweeps that owner folder for old orphans, never touching young or known objects', async () => {
    replies = (c) =>
      c.table === 'noesis_lineage_reports' && c.filters.some(([k]) => k === 'in:id')
        ? { data: [{ id: KNOWN }] }
        : { data: ownerRow };
    const old = new Date(Date.now() - 4 * 3600_000).toISOString();
    const young = new Date(Date.now() - 3600_000).toISOString();
    fake.storage.list.mockResolvedValue({
      data: [
        { name: `${ORPHAN}.json`, created_at: old },
        { name: `${KNOWN}.json`, created_at: old },
        { name: `${YOUNG_ID}.json`, created_at: young },
      ],
      error: null,
    });
    const res = await del();
    expect(res.status).toBe(200);
    expect(fake.storage.list).toHaveBeenCalledWith(`reports/${USER}`, expect.anything());
    expect(fake.storage.remove).toHaveBeenCalledWith([`reports/${USER}/${ORPHAN}.json`]);
  });

  it('a failing sweep never fails the delete', async () => {
    replies = () => ({ data: ownerRow });
    fake.storage.list.mockRejectedValue(new Error('boom'));
    expect((await del()).status).toBe(200);
  });

  it('keeps the row when object removal fails', async () => {
    replies = () => ({ data: ownerRow });
    fake.storage.remove.mockResolvedValue({ data: null, error: { message: 'x' } });
    expect((await del()).status).toBe(500);
    expect(fake.ops('noesis_lineage_reports', 'delete')).toHaveLength(0);
  });
});
