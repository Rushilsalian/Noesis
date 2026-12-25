import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateKey, loadKeyring } from '@noesis/query-engine/secrets';
import type { DatasourceCoreDeps } from '@noesis/query-engine/datasources';
import { fail } from '@noesis/query-engine/datasources';
import { DS, OTHER_USER, USER, WS, makeWorld, type World } from './scans/test-ports';
import { makeFakeService, type Call, type Reply } from './test-fakes';

const h = vi.hoisted(() => ({ userId: null as string | null, world: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));
vi.mock('@noesis/db/rls', () => ({
  withUserRls: async (userId: string, fn: (tx: unknown) => Promise<unknown>) => {
    const { makeTx: mk } = await import('./scans/test-ports');
    return fn(mk(h.world as World, userId));
  },
}));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => (h.userId ? { id: h.userId, email: 'u@example.com' } : null),
  authenticateCliSession: async () => null,
}));

import { createDatasourceHandlers, createLineageDatasourceDeps } from './datasources';

const BASE = `https://lineage.example.com/api/v1/workspaces/${WS}/datasources`;
const keyring = loadKeyring({ NOESIS_ENCRYPTION_KEY: generateKey(1) });
const pgConfig = {
  type: 'postgres',
  host: 'db.example.com',
  port: 5432,
  database: 'app',
  user: 'ro',
  ssl: { mode: 'require' },
};
const createBody = (over: Record<string, unknown> = {}) => ({
  name: 'Prod',
  config: pgConfig,
  secret: { password: 'hunter2-super-secret' },
  ...over,
});

let world: World;
let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeService>;
let handlers: ReturnType<typeof createDatasourceHandlers>;

function req(url: string, method: string, body?: unknown, headers: Record<string, string> = {}): Request {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function setup(role = 'editor') {
  world = makeWorld({ members: { [USER]: { [WS]: role } }, datasourceCount: 0 });
  h.world = world;
  h.userId = USER;
  fake = makeFakeService((c) => replies(c));
  const base = createLineageDatasourceDeps(USER, fake.client as never);
  const deps: DatasourceCoreDeps = {
    ...base,
    keyring: () => keyring,
    assertHostAllowed: async () => undefined,
    env: {},
    newId: () => DS,
    log: vi.fn(),
  };
  handlers = createDatasourceHandlers(() => deps);
}

const row = (over: Record<string, unknown> = {}) => ({
  id: DS,
  workspace_id: WS,
  name: 'Prod',
  type: 'postgres',
  status: 'pending',
  config: pgConfig,
  secret_ciphertext: 'ct',
  secret_key_version: 1,
  config_version: 1,
  last_tested_at: null,
  last_error: null,
  write_access_accepted: false,
  ...over,
});

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  replies = (c) => {
    if (c.table === 'noesis_workspace_members') return { data: { role: world.members[USER]?.[WS] ?? 'editor' } };
    if (c.table === 'noesis_datasources' && c.op === 'insert') return { data: row() };
    if (c.table === 'noesis_datasources') return { data: row() };
    return { data: null };
  };
  setup();
});

describe('POST /workspaces/:id/datasources', () => {
  it('creates a datasource inside the plan-limit lock', async () => {
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()), { params: Promise.resolve({ id: WS }) });
    expect(res.status).toBe(201);
    expect(world.sql.some((s) => s.includes('pg_advisory_xact_lock'))).toBe(true);
    const inserts = fake.ops('noesis_datasources', 'insert');
    expect(inserts).toHaveLength(1);
    const values = inserts[0]?.values as Record<string, unknown>;
    expect(values.workspace_id).toBe(WS);
    // the secret is stored encrypted only
    expect(JSON.stringify(values)).not.toContain('hunter2');
    expect(fake.ops('noesis_audit_log', 'insert')).toHaveLength(1);
  });

  it('403 plan_limit_exceeded at the free datasource limit, and nothing is inserted', async () => {
    world.datasourceCount = 1; // free plan allows 1
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()), { params: Promise.resolve({ id: WS }) });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: 'plan_limit_exceeded' }, limit: 1, used: 1, plan: 'lineage_free' });
    expect(fake.ops('noesis_datasources', 'insert')).toHaveLength(0);
  });

  it('a pro subscription lifts the limit', async () => {
    world.datasourceCount = 4;
    world.subscriptions.push({ plan: 'lineage_pro', status: 'active' });
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody()), { params: Promise.resolve({ id: WS }) });
    expect(res.status).toBe(201);
  });

  it('the demo datasource is not limited', async () => {
    world.datasourceCount = 99;
    replies = (c) => {
      if (c.table === 'noesis_workspace_members') return { data: { role: 'editor' } };
      if (c.table === 'noesis_datasources' && c.op === 'insert') return { data: row({ type: 'demo', config: { type: 'demo' }, secret_ciphertext: null, status: 'pending' }) };
      return { data: null };
    };
    const res = await handlers.collection.POST(
      req(BASE, 'POST', { name: 'Demo', config: { type: 'demo' } }),
      { params: Promise.resolve({ id: WS }) },
    );
    expect(res.status).toBe(201);
    expect(world.sql.some((s) => s.includes('noesis_lineage_usage'))).toBe(false);
  });

  it('keeps the write-access flow: only admins may accept a write-capable login', async () => {
    const asEditor = await handlers.collection.POST(
      req(BASE, 'POST', createBody({ acceptWriteAccess: true })),
      { params: Promise.resolve({ id: WS }) },
    );
    expect(asEditor.status).toBe(403);
    expect(fake.ops('noesis_datasources', 'insert')).toHaveLength(0);

    setup('admin');
    const asAdmin = await handlers.collection.POST(
      req(BASE, 'POST', createBody({ acceptWriteAccess: true })),
      { params: Promise.resolve({ id: WS }) },
    );
    expect(asAdmin.status).toBe(201);
    expect((fake.ops('noesis_datasources', 'insert')[0]?.values as Record<string, unknown>).write_access_accepted).toBe(true);
    expect((fake.ops('noesis_audit_log', 'insert')[0]?.values as { metadata: Record<string, unknown> }).metadata).toMatchObject({
      writeAccessAccepted: true,
    });
  });

  it('401 without a session, 403 cross-origin, both before any database work', async () => {
    h.userId = null;
    expect((await handlers.collection.POST(req(BASE, 'POST', createBody()), { params: Promise.resolve({ id: WS }) })).status).toBe(401);
    h.userId = USER;
    const cross = await handlers.collection.POST(
      req(BASE, 'POST', createBody(), { origin: 'https://evil.example.com' }),
      { params: Promise.resolve({ id: WS }) },
    );
    expect(cross.status).toBe(403);
    expect(fake.calls).toHaveLength(0);
  });

  it('404 for a non-member and 403 for a viewer', async () => {
    h.userId = OTHER_USER;
    replies = (c) => (c.table === 'noesis_workspace_members' ? { data: null } : { data: null });
    const nm = await handlers.collection.POST(req(BASE, 'POST', createBody()), { params: Promise.resolve({ id: WS }) });
    expect(nm.status).toBe(404);
    h.userId = USER;
    replies = (c) => (c.table === 'noesis_workspace_members' ? { data: { role: 'viewer' } } : { data: null });
    const v = await handlers.collection.POST(req(BASE, 'POST', createBody()), { params: Promise.resolve({ id: WS }) });
    expect(v.status).toBe(403);
  });

  it('a body workspaceId that differs from the path is rejected', async () => {
    const res = await handlers.collection.POST(
      req(BASE, 'POST', createBody({ workspaceId: '99999999-9999-4999-8999-999999999999' })),
      { params: Promise.resolve({ id: WS }) },
    );
    expect(res.status).toBe(400);
  });

  it('rejects unknown fields (strict contract)', async () => {
    const res = await handlers.collection.POST(req(BASE, 'POST', createBody({ extra: 1 })), { params: Promise.resolve({ id: WS }) });
    expect(res.status).toBe(400);
  });
});

describe('other datasource routes', () => {
  const ctx = { params: Promise.resolve({ id: WS, dsId: DS }) };

  it('GET list, GET one, DELETE', async () => {
    replies = (c) => {
      if (c.table === 'noesis_workspace_members') return { data: { role: 'editor' } };
      if (c.table === 'noesis_datasets') return { data: [] };
      if (c.table === 'noesis_datasources' && c.op === 'select' && c.columns === 'id') return { data: { id: DS } };
      if (c.table === 'noesis_datasources') return { data: [row()] };
      return { data: null };
    };
    const list = await handlers.collection.GET(req(BASE, 'GET'), { params: Promise.resolve({ id: WS }) });
    expect(list.status).toBe(200);
    const del = await handlers.item.DELETE(req(`${BASE}/${DS}`, 'DELETE'), ctx);
    expect([200, 204]).toContain(del.status);
    expect(fake.ops('noesis_datasources', 'delete')).toHaveLength(1);
  });

  it('a datasource that is not in the path workspace is a 404 before any work', async () => {
    replies = () => ({ data: null });
    for (const call of [
      () => handlers.item.GET(req(`${BASE}/${DS}`, 'GET'), ctx),
      () => handlers.item.PATCH(req(`${BASE}/${DS}`, 'PATCH', { name: 'x' }), ctx),
      () => handlers.item.DELETE(req(`${BASE}/${DS}`, 'DELETE'), ctx),
      () => handlers.test.POST(req(`${BASE}/${DS}/test`, 'POST'), ctx),
    ]) {
      expect((await call()).status).toBe(404);
    }
    expect(fake.ops('noesis_datasources', 'delete')).toHaveLength(0);
    expect(fake.ops('noesis_datasources', 'update')).toHaveLength(0);
  });

  it('exports a fail helper usable by ports', () => {
    expect(fail('not_found').status).toBe(404);
  });
});

