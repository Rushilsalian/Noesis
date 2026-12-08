import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const rpc = vi.fn();
const workspaceMaybeSingle = vi.fn();
const memberMaybeSingle = vi.fn();

function chain(terminal: () => unknown) {
  const c: Record<string, unknown> = {};
  c.select = () => c;
  c.eq = () => c;
  c.maybeSingle = () => terminal();
  return c;
}

vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
}));
vi.mock('@noesis/db/service', () => ({
  createServiceSupabase: () => ({
    rpc,
    from: (table: string) =>
      table === 'noesis_workspaces'
        ? chain(() => workspaceMaybeSingle())
        : chain(() => memberMaybeSingle()),
  }),
}));

import { POST } from './route';

const USER = '11111111-1111-4111-8111-111111111111';
const WS_ID = '22222222-2222-4222-8222-222222222222';
const row = {
  id: WS_ID,
  name: 'Acme',
  slug: 'acme',
  plan: 'free',
  created_at: '2026-01-01T00:00:00+00:00',
  created_by: USER,
};

function req(
  body: unknown,
  headers: Record<string, string> = {},
  raw?: string,
): Request {
  return new Request('https://app.example.com/api/v1/workspaces', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: raw ?? JSON.stringify(body),
  });
}
const valid = { name: 'Acme', slug: 'acme' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  rpc.mockResolvedValue({ data: row, error: null });
  workspaceMaybeSingle.mockResolvedValue({ data: row, error: null });
  memberMaybeSingle.mockResolvedValue({ data: { role: 'owner' }, error: null });
});

describe('POST /api/v1/workspaces', () => {
  it('415 on wrong content type', async () => {
    const res = await POST(req(valid, { 'content-type': 'text/plain' }));
    expect(res.status).toBe(415);
    expect((await res.json()).error.code).toBe('unsupported_media_type');
  });

  it('403 on cross origin', async () => {
    const res = await POST(req(valid, { origin: 'https://evil.com' }));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('forbidden');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('allows matching origin', async () => {
    const res = await POST(req(valid, { origin: 'https://app.example.com' }));
    expect(res.status).toBe(201);
  });

  it('400 on bad JSON', async () => {
    const res = await POST(req(null, {}, '{nope'));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('validation_failed');
  });

  it('400 on Zod failure with details', async () => {
    const res = await POST(req({ name: '', slug: 'x' }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('validation_failed');
    expect(body.error.details.length).toBeGreaterThan(0);
    expect(body.error.details[0]).toHaveProperty('path');
  });

  it('401 when unauthenticated, before any DB work', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'x' } });
    const res = await POST(req(valid));
    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('201 on create, owner from session', async () => {
    const res = await POST(req(valid));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toEqual({
      workspace: {
        id: WS_ID,
        name: 'Acme',
        slug: 'acme',
        plan: 'free',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      role: 'owner',
      created: true,
    });
    expect(rpc).toHaveBeenCalledWith('noesis_create_workspace', {
      p_name: 'Acme',
      p_slug: 'acme',
      p_owner: USER,
    });
  });

  it('sets Cache-Control and x-request-id on success and error', async () => {
    const ok = await POST(req(valid));
    expect(ok.headers.get('cache-control')).toBe('no-store');
    expect(ok.headers.get('x-request-id')).toBeTruthy();
    const bad = await POST(req(valid, { 'content-type': 'text/plain' }));
    expect(bad.headers.get('cache-control')).toBe('no-store');
    const body = await bad.json();
    expect(body.error.requestId).toBe(bad.headers.get('x-request-id'));
  });

  it('200 replay on 23505 when caller owns the slug', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'dup' } });
    const res = await POST(req(valid));
    expect(res.status).toBe(200);
    expect((await res.json()).created).toBe(false);
  });

  it('409 on 23505 when another user owns the slug', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'dup' } });
    workspaceMaybeSingle.mockResolvedValue({
      data: { ...row, created_by: '33333333-3333-4333-8333-333333333333' },
      error: null,
    });
    const res = await POST(req(valid));
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('slug_taken');
  });

  it('409 on 23505 when creator but no owner membership', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'dup' } });
    memberMaybeSingle.mockResolvedValue({ data: null, error: null });
    const res = await POST(req(valid));
    expect(res.status).toBe(409);
  });

  it('403 workspace_limit when slug not owned', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'noesis_workspace_limit' },
    });
    workspaceMaybeSingle.mockResolvedValue({ data: null, error: null });
    const res = await POST(req(valid));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('workspace_limit');
  });

  it('200 replay on P0001 limit when caller already owns the slug', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'noesis_workspace_limit' },
    });
    const res = await POST(req(valid));
    expect(res.status).toBe(200);
    expect((await res.json()).created).toBe(false);
  });

  it('500 on other P0001', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'something else' } });
    const res = await POST(req(valid));
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe('internal');
  });

  it('400 on 23514', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23514', message: 'check' } });
    const res = await POST(req(valid));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('validation_failed');
  });

  it.each(['42501', '22004', '23503', '23502', 'XX000'])('500 without leak on %s', async (code) => {
    rpc.mockResolvedValue({
      data: null,
      error: { code, message: 'secret table detail', details: 'secret' },
    });
    const res = await POST(req(valid));
    expect(res.status).toBe(500);
    const text = JSON.stringify(await res.json());
    expect(text).not.toContain('secret');
    expect(text).not.toContain(code);
  });

  it('500 on thrown error without leak', async () => {
    rpc.mockRejectedValue(new Error('connection string postgres://secret'));
    const res = await POST(req(valid));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });

  it('logs no body or user email', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23514', message: 'check' } });
    await POST(req(valid));
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain('Acme');
    expect(logged).toContain('23514');
  });
});
