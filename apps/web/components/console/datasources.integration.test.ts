import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TestSession } from '@noesis/query-engine/connectors';
import type { Connector } from '@noesis/query-engine';
import { encryptSecret, generateKey, loadKeyring } from '@noesis/query-engine/secrets';
import { USER, makeFakeService, type Call, type Reply } from '../../lib/server/lineage/test-fakes';
import type { DatasourceDeps } from '../../lib/server/datasources/service';

const h = vi.hoisted(() => ({ deps: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));
vi.mock('../../lib/server/datasources/deps', () => ({ createDatasourceDeps: () => h.deps }));

import { GET as LIST, POST as CREATE } from '../../app/api/v1/datasources/route';
import { DELETE, GET as GET_ONE, PATCH } from '../../app/api/v1/datasources/[id]/route';
import { POST as TEST } from '../../app/api/v1/datasources/[id]/test/route';
import { GET as SCHEMA } from '../../app/api/v1/datasources/[id]/schema/route';
import { datasourcesApi } from './resources';
import { installBridge } from './test-bridge';
import { createMemoryStore } from '../../lib/server/rate-limit/memory-store';
import { setLimitStore } from '../../lib/server/rate-limit';

const WS = '44444444-4444-4444-8444-444444444444';
const DS = '55555555-5555-4555-8555-555555555555';
const keyring = loadKeyring({ NOESIS_ENCRYPTION_KEY: generateKey(1) });
const pgConfig = {
  type: 'postgres',
  host: 'db.example.com',
  port: 5432,
  database: 'app',
  user: 'reader',
  ssl: { mode: 'verify-full' },
};
const row = (over: Record<string, unknown> = {}) => ({
  id: DS,
  workspace_id: WS,
  name: 'Prod',
  type: 'postgres',
  status: 'active',
  config: pgConfig,
  secret_ciphertext: encryptSecret('pw-secret', { datasourceId: DS, workspaceId: WS }, keyring),
  secret_key_version: 1,
  config_version: 3,
  last_tested_at: '2026-12-01T10:00:00+00:00',
  last_error: null,
  write_access_accepted: false,
  ...over,
});

let role: string | null;
let dsRow: Record<string, unknown> | null;
let grants: string[];
let fake: ReturnType<typeof makeFakeService>;

const replies = (c: Call): Reply => {
  if (c.table === 'noesis_workspace_members') return { data: role ? { role } : null };
  if (c.table === 'noesis_datasources') {
    if (c.op === 'select') {
      const isList = c.filters.some(([k]) => k === 'eq:workspace_id') && !c.filters.some(([k]) => k === 'eq:id');
      return { data: isList && !c.filters.some(([k]) => k === 'eq:type') ? [dsRow] : dsRow };
    }
    if (c.op === 'insert') return { data: row({ ...(c.values as object), config_version: 1 }) };
    if (c.op === 'update') return { data: { ...(dsRow ?? row()), ...(c.values as object) } };
    return {};
  }
  return {};
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  dsRow = row();
  grants = ['GRANT SELECT ON `app`.* TO `u`@`%`'];
  fake = makeFakeService(replies);
  const connector: Connector = {
    dialect: 'postgres',
    execute: async () => ({
      columns: [],
      rows: [['public', 'orders', 'BASE TABLE', 'id', 'integer', 'NO']],
      truncated: false,
    }),
  };
  const session: TestSession = {
    dialect: 'mysql',
    serverVersion: async () => '8.0.36',
    query: async (sql) => (sql === 'SHOW GRANTS' ? grants.map((g) => ({ g })) : [{ n: 0 }]),
    ddlProbe: async () => ({ kind: 'error', code: null }),
    close: async () => undefined,
  };
  h.deps = {
    db: fake.client as unknown as DatasourceDeps['db'],
    now: () => new Date('2026-12-02T00:00:00Z'),
    newId: () => DS,
    env: {},
    keyring: () => keyring,
    getConnector: async () => connector,
    openTestSession: async () => session,
    assertHostAllowed: async () => undefined,
    log: () => undefined,
  } satisfies DatasourceDeps;
  installBridge([
    { method: 'GET', path: '/api/v1/datasources', handler: LIST },
    { method: 'POST', path: '/api/v1/datasources', handler: CREATE },
    { method: 'GET', path: '/api/v1/datasources/:id', handler: GET_ONE },
    { method: 'DELETE', path: '/api/v1/datasources/:id', handler: DELETE },
    { method: 'PATCH', path: '/api/v1/datasources/:id', handler: PATCH },
    { method: 'POST', path: '/api/v1/datasources/:id/test', handler: TEST },
    { method: 'GET', path: '/api/v1/datasources/:id/schema', handler: SCHEMA },
  ]);
});
afterEach(() => vi.unstubAllGlobals());

describe('console <-> datasources routes', () => {
  it('list and get parse as DatasourceSummary', async () => {
    const list = await datasourcesApi.list(WS);
    expect(list.ok).toBe(true);
    expect(list.ok && list.data).toHaveLength(1);
    const one = await datasourcesApi.get(DS);
    expect(one).toMatchObject({ ok: true, data: { id: DS, configVersion: 3, hasSecret: true } });
  });

  it('create (postgres and demo) parses the new summary', async () => {
    const pg = await datasourcesApi.create({
      workspaceId: WS,
      name: 'Prod',
      config: pgConfig,
      secret: { password: 'x' },
    });
    expect(pg).toMatchObject({ ok: true, status: 201 });
    dsRow = row({ type: 'demo', config: { type: 'demo' }, secret_ciphertext: null });
    const demo = await datasourcesApi.create({ workspaceId: WS, name: 'Demo', config: { type: 'demo' } });
    expect(demo.ok).toBe(true);
  });

  it('test sends {} through the Origin/content-type guard and parses a passing result', async () => {
    const r = await datasourcesApi.test(DS);
    expect(r).toMatchObject({ ok: true, status: 200, data: { ok: true, readOnly: { ok: true, findings: [] } } });
  });

  it('a writable account is 200 with ok:false and findings', async () => {
    grants = ['GRANT SELECT, INSERT, UPDATE ON *.* TO `u`@`%`'];
    const r = await datasourcesApi.test(DS);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.ok).toBe(false);
      expect(r.data.readOnly.findings.length).toBeGreaterThan(0);
    }
  });

  it('a writable account with accepted write access is usable and flagged', async () => {
    grants = ['GRANT SELECT, INSERT, UPDATE ON *.* TO `u`@`%`'];
    dsRow = row({ write_access_accepted: true });
    const r = await datasourcesApi.test(DS);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.ok).toBe(true);
      expect(r.data.writeAccessAccepted).toBe(true);
      expect(r.data.readOnly.ok).toBe(false);
      expect(r.data.readOnly.findings.length).toBeGreaterThan(0);
    }
    const persisted = fake.calls.find((c) => c.table === 'noesis_datasources' && c.op === 'update');
    expect(persisted?.values).toMatchObject({ status: 'active', last_error: null });
  });

  it('a read-only account reports writeAccessAccepted false even when accepted', async () => {
    dsRow = row({ write_access_accepted: true });
    const r = await datasourcesApi.test(DS);
    expect(r).toMatchObject({ ok: true, data: { ok: true, writeAccessAccepted: false, readOnly: { ok: true } } });
  });

  it('accepting write access needs the admin role and resets the status for a re-test', async () => {
    role = 'editor';
    expect(await datasourcesApi.update(DS, { acceptWriteAccess: true })).toMatchObject({
      ok: false,
      error: { code: 'forbidden' },
    });
    expect(fake.calls.some((c) => c.table === 'noesis_datasources' && c.op === 'update')).toBe(false);
    role = 'admin';
    const r = await datasourcesApi.update(DS, { acceptWriteAccess: true });
    expect(r).toMatchObject({ ok: true, data: { writeAccessAccepted: true, status: 'pending' } });
  });

  it('a config or password change clears accepted write access unless it is re-sent', async () => {
    dsRow = row({ write_access_accepted: true });
    const r = await datasourcesApi.update(DS, { secret: { password: 'new-pw' } });
    expect(r).toMatchObject({ ok: true, data: { writeAccessAccepted: false, status: 'pending' } });
  });

  it('editors can require read-only again', async () => {
    dsRow = row({ write_access_accepted: true });
    const r = await datasourcesApi.update(DS, { acceptWriteAccess: false });
    expect(r).toMatchObject({ ok: true, data: { writeAccessAccepted: false, status: 'pending' } });
  });

  it('schema parses as SchemaResponse', async () => {
    const r = await datasourcesApi.schema(DS);
    expect(r).toMatchObject({ ok: true, data: { tables: [{ name: 'orders' }] } });
  });

  it('remove returns 204 and viewers get a typed forbidden error', async () => {
    expect(await datasourcesApi.remove(DS)).toMatchObject({ ok: true, status: 204 });
    role = 'viewer';
    expect(await datasourcesApi.list(WS)).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });
});

beforeEach(() => setLimitStore(createMemoryStore()));
