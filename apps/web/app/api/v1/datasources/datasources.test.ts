import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DatasourceError } from '@noesis/query-engine/connectors';
import type { TestSession } from '@noesis/query-engine/connectors';
import { NetError } from '@noesis/query-engine/net';
import { encryptSecret, generateKey, loadKeyring } from '@noesis/query-engine/secrets';
import type { Connector } from '@noesis/query-engine';
import { chartRow, datasetRow, DASHBOARD, WS as EWS } from '../../../../lib/server/embed/test-fakes';
import { rowToChart } from '../../../../lib/server/embed/mappers';
import { configureEmbedEngine } from '../../../../lib/server/embed/engine';
import { USER, makeFakeService, type Call, type Reply } from '../../../../lib/server/lineage/test-fakes';
import type { DatasourceDeps } from '../../../../lib/server/datasources/service';
import { resetRateLimits } from '../../../../lib/server/lineage/rate-limit';
import { createMemoryStore } from '../../../../lib/server/rate-limit/memory-store';
import { setLimitStore } from '../../../../lib/server/rate-limit';

const h = vi.hoisted(() => ({ deps: null as unknown, getUser: vi.fn() }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => ({}) }));
vi.mock('@noesis/auth', () => ({
  getCurrentUser: async () => {
    const r = await h.getUser();
    return r?.error || !r?.data?.user ? null : r.data.user;
  },
  authenticateCliSession: async () => null,
}));
vi.mock('../../../../lib/server/datasources/deps', () => ({ createDatasourceDeps: () => h.deps }));

import { GET, POST } from './route';
import { DELETE, GET as GET_ONE, PATCH } from './[id]/route';
import { POST as TEST } from './[id]/test/route';
import { GET as SCHEMA } from './[id]/schema/route';

const WS = '44444444-4444-4444-8444-444444444444';
const DS = '55555555-5555-4555-8555-555555555555';
const PASSWORD = 'hunter2-super-secret';
const keyring = loadKeyring({ NOESIS_ENCRYPTION_KEY: generateKey(1) });
const pgConfig = {
  type: 'postgres',
  host: 'db.example.com',
  port: 5432,
  database: 'app',
  user: 'reader',
  ssl: { mode: 'verify-full' },
};

function row(over: Record<string, unknown> = {}) {
  return {
    id: DS,
    workspace_id: WS,
    name: 'Prod',
    type: 'postgres',
    status: 'active',
    config: pgConfig,
    secret_ciphertext: encryptSecret(PASSWORD, { datasourceId: DS, workspaceId: WS }, keyring),
    secret_key_version: 1,
    config_version: 3,
    write_access_accepted: false,
    last_tested_at: null,
    last_error: null,
    ...over,
  };
}

function req(method: string, body?: unknown, headers: Record<string, string> = {}, url = 'https://app.example.com/api/v1/datasources'): Request {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
const params = (id = DS) => ({ params: Promise.resolve({ id }) });

let role: string | null;
let dsRow: Record<string, unknown> | null;
let datasetsUsing: unknown[];
let updateReturns: 'row' | 'none';
let cacheRow: Record<string, unknown> | null;
let fake: ReturnType<typeof makeFakeService>;
let session: TestSession | Error;
let connectorRows: unknown[][];
let assertHost: (h: string) => Promise<void>;
let keyringFn: () => typeof keyring;
const logs: string[] = [];

function replies(c: Call): Reply {
  if (c.table === 'noesis_workspace_members') return { data: role ? { role } : null };
  if (c.table === 'noesis_datasources') {
    if (c.op === 'select') return { data: dsRow };
    if (c.op === 'insert') return { data: row({ ...(c.values as object), config_version: 1 }) };
    if (c.op === 'update') return { data: updateReturns === 'row' ? { ...(dsRow ?? row()), ...(c.values as object) } : null };
    return {};
  }
  if (c.table === 'noesis_datasets') return { data: datasetsUsing };
  if (c.table === 'noesis_query_cache' && c.op === 'select') return { data: cacheRow };
  return {};
}

function buildDeps(): DatasourceDeps {
  const connector: Connector = {
    dialect: 'postgres',
    execute: async () => ({ columns: [], rows: connectorRows, truncated: false }),
  };
  return {
    db: fake.client as unknown as DatasourceDeps['db'],
    now: () => new Date('2026-12-02T00:00:00Z'),
    newId: () => DS,
    env: {},
    keyring: () => keyringFn(),
    getConnector: async () => connector,
    openTestSession: async () => {
      if (session instanceof Error) throw session;
      return session;
    },
    assertHostAllowed: (host) => assertHost(host),
    log: (e) => {
      logs.push(JSON.stringify(e));
    },
  };
}

function mysqlSession(grants: string[]): TestSession {
  return {
    dialect: 'mysql',
    serverVersion: async () => '8.0.36',
    query: async (sql) => {
      if (sql === 'SHOW GRANTS') return grants.map((g) => ({ g }));
      return [{ n: 0 }];
    },
    ddlProbe: async () => ({ kind: 'error', code: null }),
    close: async () => undefined,
  };
}

const ops = (table: string, op: Call['op']) => fake.calls.filter((c) => c.table === table && c.op === op);

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  logs.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  role = 'editor';
  dsRow = row();
  datasetsUsing = [];
  updateReturns = 'row';
  cacheRow = null;
  session = mysqlSession(['GRANT SELECT ON `app`.* TO `u`@`%`']);
  connectorRows = [];
  assertHost = async () => undefined;
  keyringFn = () => keyring;
  fake = makeFakeService(replies);
  h.deps = buildDeps();
});

const createBody = { workspaceId: WS, name: 'Prod', config: pgConfig, secret: { password: PASSWORD } };

describe('guards', () => {
  it('403 cross-origin and 401 unauthenticated before any DB work', async () => {
    expect((await POST(req('POST', createBody, { origin: 'https://evil.com' }))).status).toBe(403);
    h.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'x' } });
    const res = await POST(req('POST', createBody));
    expect(res.status).toBe(401);
    expect(fake.calls).toHaveLength(0);
  });
  it('415 / 400 for bad content type or body (after auth)', async () => {
    const r1 = await POST(new Request('https://app.example.com/api/v1/datasources', { method: 'POST', body: '{}' }));
    expect(r1.status).toBe(415);
    const r2 = await POST(req('POST', { ...createBody, secret: undefined }));
    expect(r2.status).toBe(400);
    expect(fake.calls).toHaveLength(0);
  });
  it('sets no-store', async () => {
    const res = await GET(req('GET', undefined, {}, `https://app.example.com/api/v1/datasources?workspaceId=${WS}`));
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('POST /datasources', () => {
  it('201 encrypts the password with row-bound AAD and never returns secrets', async () => {
    const res = await POST(req('POST', createBody));
    expect(res.status).toBe(201);
    const text = await res.text();
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain('ciphertext');
    expect(JSON.parse(text).datasource).toMatchObject({ id: DS, hasSecret: true, status: 'pending' });
    const ins = ops('noesis_datasources', 'insert')[0]?.values as Record<string, unknown>;
    expect(ins.status).toBe('pending');
    expect(String(ins.secret_ciphertext)).toMatch(/^v1\./);
    expect(JSON.stringify(ins)).not.toContain(PASSWORD);
    expect(JSON.stringify(ins.config)).not.toContain('password');
    expect(ops('noesis_audit_log', 'insert')).toHaveLength(1);
    expect(JSON.stringify(ops('noesis_audit_log', 'insert')[0]?.values)).not.toContain(PASSWORD);
  });
  it('403 for viewers, 404 for non-members (no insert)', async () => {
    role = 'viewer';
    expect((await POST(req('POST', createBody))).status).toBe(403);
    role = null;
    expect((await POST(req('POST', createBody))).status).toBe(404);
    expect(ops('noesis_datasources', 'insert')).toHaveLength(0);
  });
  it('422 blocked_host and no insert', async () => {
    assertHost = async () => {
      throw new NetError('blocked_host');
    };
    const res = await POST(req('POST', { ...createBody, config: { ...pgConfig, host: '169.254.169.254' } }));
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe('blocked_host');
    expect(ops('noesis_datasources', 'insert')).toHaveLength(0);
  });
  it('rejects mssql trustServerCertificate unless private hosts are allowed', async () => {
    const res = await POST(
      req('POST', {
        workspaceId: WS,
        name: 'M',
        config: { type: 'mssql', host: 'x.example.com', port: 1433, database: 'd', user: 'u', trustServerCertificate: true },
        secret: { password: 'p' },
      }),
    );
    expect(res.status).toBe(400);
  });
  it('fails closed with 500 when the encryption key is missing (no plaintext fallback)', async () => {
    keyringFn = () => {
      throw new Error('missing');
    };
    const res = await POST(req('POST', createBody));
    expect(res.status).toBe(500);
    expect(ops('noesis_datasources', 'insert')).toHaveLength(0);
  });
  it('demo create has no secret and is idempotent per workspace', async () => {
    const demoBody = { workspaceId: WS, name: 'Demo', config: { type: 'demo' } };
    dsRow = null;
    const res = await POST(req('POST', demoBody));
    expect(res.status).toBe(201);
    const ins = ops('noesis_datasources', 'insert')[0]?.values as Record<string, unknown>;
    expect(ins.secret_ciphertext).toBeNull();
    dsRow = row({ type: 'demo', config: { type: 'demo' }, secret_ciphertext: null });
    const again = await POST(req('POST', demoBody));
    expect(again.status).toBe(200);
  });
});

describe('GET', () => {
  it('lists summaries for editors only', async () => {
    fake = makeFakeService((c) => (c.table === 'noesis_datasources' ? { data: [row()] } : replies(c)));
    h.deps = buildDeps();
    const res = await GET(req('GET', undefined, {}, `https://app.example.com/api/v1/datasources?workspaceId=${WS}`));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain('ciphertext');
    expect(JSON.parse(text).datasources).toHaveLength(1);
    role = 'viewer';
    expect(
      (await GET(req('GET', undefined, {}, `https://app.example.com/api/v1/datasources?workspaceId=${WS}`))).status,
    ).toBe(403);
    role = null;
    expect(
      (await GET(req('GET', undefined, {}, `https://app.example.com/api/v1/datasources?workspaceId=${WS}`))).status,
    ).toBe(404);
  });
  it('a membership lookup failure is a 500, not "not a member"', async () => {
    fake = makeFakeService((c) =>
      c.table === 'noesis_workspace_members' ? { error: { code: 'XX000' } } : replies(c),
    );
    h.deps = buildDeps();
    expect((await GET_ONE(req('GET'), params())).status).toBe(500);
  });
  it('404 for non-members of the datasource workspace', async () => {
    role = null;
    expect((await GET_ONE(req('GET'), params())).status).toBe(404);
    dsRow = null;
    role = 'owner';
    expect((await GET_ONE(req('GET'), params())).status).toBe(404);
  });
  it('400 on a bad id', async () => {
    expect((await GET_ONE(req('GET'), params('nope'))).status).toBe(400);
  });
});

describe('PATCH /datasources/:id', () => {
  it('rejects changing an existing postgres datasource to demo', async () => {
    const res = await PATCH(req('PATCH', { config: { type: 'demo' } }), params());
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('validation_failed');
    expect(ops('noesis_datasources', 'update')).toHaveLength(0);
  });
  it('rejects any type change (postgres to mysql)', async () => {
    const res = await PATCH(
      req('PATCH', { config: { type: 'mysql', host: 'h.example.com', port: 3306, database: 'd', user: 'u', ssl: { mode: 'require' } } }),
      params(),
    );
    expect(res.status).toBe(400);
    expect(ops('noesis_datasources', 'update')).toHaveLength(0);
  });
  it('rejects a smuggled top-level type field (strict schema)', async () => {
    const res = await PATCH(req('PATCH', { type: 'demo' }), params());
    expect(res.status).toBe(400);
    expect(ops('noesis_datasources', 'update')).toHaveLength(0);
  });
  it('demo datasources cannot be reconfigured', async () => {
    dsRow = row({ type: 'demo', config: { type: 'demo' }, secret_ciphertext: null });
    expect((await PATCH(req('PATCH', { secret: { password: 'x' } }), params())).status).toBe(400);
  });
  it('a new password bumps config_version, resets status, re-encrypts and purges cache', async () => {
    const res = await PATCH(req('PATCH', { secret: { password: 'new-password' } }), params());
    expect(res.status).toBe(200);
    expect(await res.clone().text()).not.toContain('new-password');
    const upd = ops('noesis_datasources', 'update')[0];
    const v = upd?.values as Record<string, unknown>;
    expect(v).toMatchObject({ config_version: 4, status: 'pending', last_error: null });
    expect(String(v.secret_ciphertext)).toMatch(/^v1\./);
    expect(JSON.stringify(v)).not.toContain('new-password');
    expect(upd?.filters).toContainEqual(['eq:config_version', 3]);
    expect(ops('noesis_query_cache', 'delete')[0]?.filters).toContainEqual(['eq:datasource_id', DS]);
  });
  it('rename only keeps the version and the cache', async () => {
    await PATCH(req('PATCH', { name: 'Renamed' }), params());
    const v = ops('noesis_datasources', 'update')[0]?.values as Record<string, unknown>;
    expect(v).toEqual({ name: 'Renamed' });
    expect(ops('noesis_query_cache', 'delete')).toHaveLength(0);
  });
  it('409 version_conflict on a concurrent change', async () => {
    updateReturns = 'none';
    const res = await PATCH(req('PATCH', { name: 'X' }), params());
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('version_conflict');
  });
  it('403 for viewers', async () => {
    role = 'viewer';
    expect((await PATCH(req('PATCH', { name: 'X' }), params())).status).toBe(403);
  });
});

describe('DELETE /datasources/:id', () => {
  it('409 in_use when datasets exist', async () => {
    datasetsUsing = [{ id: 'd1' }];
    const res = await DELETE(req('DELETE'), params());
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('in_use');
    expect(ops('noesis_datasources', 'delete')).toHaveLength(0);
  });
  it('204 otherwise, scoped by workspace', async () => {
    const res = await DELETE(req('DELETE'), params());
    expect(res.status).toBe(204);
    expect(ops('noesis_datasources', 'delete')[0]?.filters).toContainEqual(['eq:workspace_id', WS]);
  });
});

describe('POST /datasources/:id/test', () => {
  it('active on a read-only account', async () => {
    const res = await TEST(req('POST'), params());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, serverVersion: '8.0.36', readOnly: { ok: true, findings: [] } });
    expect(ops('noesis_datasources', 'update')[0]?.values).toMatchObject({ status: 'active', last_error: null });
  });
  it('rejects a writable account: ok=false, status error, datasource_not_read_only', async () => {
    session = mysqlSession(['GRANT SELECT, INSERT, UPDATE ON *.* TO `u`@`%`']);
    const res = await TEST(req('POST'), params());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.readOnly.findings[0].code).toBe('grant_write');
    expect(ops('noesis_datasources', 'update')[0]?.values).toMatchObject({
      status: 'error',
      last_error: 'datasource_not_read_only',
    });
  });
  it('maps connection failures to typed errors and stores only the code', async () => {
    session = new DatasourceError('datasource_auth_failed');
    const res = await TEST(req('POST'), params());
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe('datasource_auth_failed');
    expect(ops('noesis_datasources', 'update')[0]?.values).toMatchObject({
      status: 'error',
      last_error: 'datasource_auth_failed',
    });
    session = new DatasourceError('blocked_host');
    expect((await TEST(req('POST'), params())).status).toBe(422);
    session = new Error('raw driver text with password');
    const r = await TEST(req('POST'), params());
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain('password');
  });
  it('403 for viewers', async () => {
    role = 'viewer';
    expect((await TEST(req('POST'), params())).status).toBe(403);
  });
});

describe('GET /datasources/:id/schema', () => {
  const url = `https://app.example.com/api/v1/datasources/${DS}/schema`;
  it('409 datasource_inactive unless the test passed', async () => {
    dsRow = row({ status: 'pending' });
    const res = await SCHEMA(req('GET', undefined, {}, url), params());
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('datasource_inactive');
  });
  it('returns the schema and caches it for 10 minutes', async () => {
    connectorRows = [['public', 'orders', 'BASE TABLE', 'id', 'integer', 'NO']];
    const res = await SCHEMA(req('GET', undefined, {}, url), params());
    expect(res.status).toBe(200);
    expect((await res.json()).tables[0].name).toBe('orders');
    const ins = ops('noesis_query_cache', 'insert')[0]?.values as Record<string, unknown>;
    expect(ins.cache_key).toBe(`schema:${DS}:3`);
    expect(ins.datasource_id).toBe(DS);
    expect(ins.expires_at).toBe('2026-12-02T00:10:00.000Z');
  });
  it('serves a fresh cache entry without touching the customer database', async () => {
    cacheRow = { result: { tables: [], truncated: false }, expires_at: '2026-12-02T00:05:00Z' };
    const getConnector = vi.fn();
    h.deps = { ...buildDeps(), getConnector };
    const res = await SCHEMA(req('GET', undefined, {}, url), params());
    expect(res.status).toBe(200);
    expect(getConnector).not.toHaveBeenCalled();
  });
  it('demo datasources expose only the two demo tables, whatever the database returns', async () => {
    dsRow = row({ type: 'demo', config: { type: 'demo' }, secret_ciphertext: null });
    connectorRows = [
      ['pg_catalog', 'pg_authid', 'BASE TABLE', 'rolpassword', 'text', 'YES'],
      ['public', 'some_other_product', 'BASE TABLE', 'secret', 'text', 'YES'],
      ['public', 'noesis_demo_orders', 'BASE TABLE', 'order_id', 'integer', 'NO'],
    ];
    const res = await SCHEMA(req('GET', undefined, {}, `${url}?schema=pg_catalog`), params());
    const body = await res.json();
    expect(body.tables.map((t: { name: string }) => t.name)).toEqual(['noesis_demo_orders']);
  });
  it('400 on an invalid schema filter', async () => {
    expect((await SCHEMA(req('GET', undefined, {}, `${url}?schema=a;drop`), params())).status).toBe(400);
  });
});

describe('rate limits (test and schema routes)', () => {
  it('429 rate_limited after the per-user limit, before any customer-database work', async () => {
    let opened = 0;
    h.deps = {
      ...buildDeps(),
      openTestSession: async () => {
        opened++;
        return mysqlSession(['GRANT SELECT ON `app`.* TO `u`@`%`']);
      },
    };
    let last = 200;
    for (let i = 0; i < 11; i++) last = (await TEST(req('POST'), params())).status;
    expect(last).toBe(429);
    expect(opened).toBe(10);
  });
  it('limits schema requests per user', async () => {
    const url = `https://app.example.com/api/v1/datasources/${DS}/schema`;
    let status = 200;
    for (let i = 0; i < 31; i++) status = (await SCHEMA(req('GET', undefined, {}, url), params())).status;
    expect(status).toBe(429);
    const body = await (await SCHEMA(req('GET', undefined, {}, url), params())).json();
    expect(body.error.code).toBe('rate_limited');
  });
});

describe('logging', () => {
  it('never logs the password', async () => {
    keyringFn = () => {
      throw new Error(`boom ${PASSWORD}`);
    };
    await POST(req('POST', createBody));
    expect(logs.join('\n')).not.toContain(PASSWORD);
    expect(vi.mocked(console.error).mock.calls.flat().join('\n')).not.toContain(PASSWORD);
  });
});

beforeEach(() => setLimitStore(createMemoryStore()));

describe('POST /datasources/:id/test rechecks tenant column types of published datasets', () => {
  const published = {
    id: DASHBOARD,
    workspaceId: EWS,
    name: 'Sales',
    slug: 'sales',
    status: 'published',
    version: 4,
    publishedAt: '2026-12-02T00:00:00.000Z',
    filters: [],
    charts: [rowToChart(chartRow())],
  };
  const withPublished = (types: () => Promise<Map<string, string> | null>) => {
    configureEmbedEngine({ getConnector: async () => Promise.reject(new Error('x')), columnTypes: types });
    const base = fake.client as unknown as { from: (t: string) => unknown };
    const prev = replies;
    fake = makeFakeService((c) => {
      if (c.table === 'noesis_dashboards') return { data: [{ published_spec: published }] };
      if (c.table === 'noesis_datasets') return { data: [datasetRow()] };
      return prev(c);
    });
    void base;
    h.deps = buildDeps();
  };

  it('a mismatch keeps the datasource inactive (status error) and reports ok=false', async () => {
    withPublished(async () => new Map([['tenant_id', 'integer']]));
    const res = await TEST(req('POST'), params());
    expect((await res.json()).ok).toBe(false);
    expect(ops('noesis_datasources', 'update')[0]?.values).toMatchObject({
      status: 'error',
      last_error: 'dataset_tenant_type_mismatch',
    });
  });
  it('an unverifiable column type fails closed too', async () => {
    withPublished(async () => Promise.reject(new Error('unreachable')));
    expect((await (await TEST(req('POST'), params())).json()).ok).toBe(false);
  });
  it('a matching type activates the datasource', async () => {
    withPublished(async () => new Map([['tenant_id', 'text']]));
    expect((await (await TEST(req('POST'), params())).json()).ok).toBe(true);
    expect(ops('noesis_datasources', 'update')[0]?.values).toMatchObject({ status: 'active', last_error: null });
  });
});
