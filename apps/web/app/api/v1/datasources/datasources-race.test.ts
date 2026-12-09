import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TestSession } from '@noesis/query-engine/connectors';
import { encryptSecret, generateKey, loadKeyring } from '@noesis/query-engine/secrets';
import { USER, makeFakeService, type Call, type Reply } from '../../../../lib/server/lineage/test-fakes';
import type { DatasourceDeps } from '../../../../lib/server/datasources/service';
import { createMemoryStore } from '../../../../lib/server/rate-limit/memory-store';
import { setLimitStore } from '../../../../lib/server/rate-limit';
import { resetRateLimits } from '../../../../lib/server/lineage/rate-limit';

/**
 * Phase 3 task 3.7, checklist item 4: a datasource PATCH (config_version bump, status pending)
 * that lands while a connection test is running must stay pending: the test result is written
 * only `where config_version = <the version it tested>`. Uses a STATEFUL fake that applies the
 * version guard the way Postgres would, so the final row state is what is asserted.
 */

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

import { POST as TEST } from './[id]/test/route';

const WS = '44444444-4444-4444-8444-444444444444';
const DS = '55555555-5555-4555-8555-555555555555';
const keyring = loadKeyring({ NOESIS_ENCRYPTION_KEY: generateKey(1) });
const pgConfig = { type: 'postgres', host: 'db.example.com', port: 5432, database: 'app', user: 'reader', ssl: { mode: 'verify-full' } };

let state: Record<string, unknown>;
let fake: ReturnType<typeof makeFakeService>;
let onServerVersion: () => void;

const initial = (over: Record<string, unknown> = {}) => ({
  id: DS,
  workspace_id: WS,
  name: 'Prod',
  type: 'postgres',
  status: 'pending',
  config: pgConfig,
  secret_ciphertext: encryptSecret('pw', { datasourceId: DS, workspaceId: WS }, keyring),
  secret_key_version: 1,
  config_version: 3,
  last_tested_at: null,
  last_error: null,
  ...over,
});

function replies(c: Call): Reply {
  if (c.table === 'noesis_workspace_members') return { data: { role: 'editor' } };
  if (c.table === 'noesis_datasources') {
    if (c.op === 'select') return { data: state };
    if (c.op === 'update') {
      // Apply the update only when every eq filter still matches (a Postgres UPDATE ... WHERE).
      const matches = c.filters.every(([k, v]) => !k.startsWith('eq:') || state[k.slice(3)] === v);
      if (matches) state = { ...state, ...(c.values as object) };
      return { data: matches ? state : null };
    }
  }
  if (c.table === 'noesis_datasets') return { data: [] };
  return {};
}

const session = (): TestSession => ({
  dialect: 'mysql',
  serverVersion: async () => {
    onServerVersion();
    return '8.0.36';
  },
  query: async (sql) => (sql === 'SHOW GRANTS' ? [{ g: 'GRANT SELECT ON `app`.* TO `u`@`%`' }] : [{ n: 0 }]),
  ddlProbe: async () => ({ kind: 'error', code: null }),
  close: async () => undefined,
});

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  setLimitStore(createMemoryStore());
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.getUser.mockResolvedValue({ data: { user: { id: USER } }, error: null });
  state = initial();
  onServerVersion = () => undefined;
  fake = makeFakeService(replies);
  const deps: DatasourceDeps = {
    db: fake.client as unknown as DatasourceDeps['db'],
    now: () => new Date('2026-12-02T00:00:00Z'),
    newId: () => DS,
    env: {},
    keyring: () => keyring,
    getConnector: async () => ({ dialect: 'postgres', execute: async () => ({ columns: [], rows: [], truncated: false }) }),
    openTestSession: async () => session(),
    assertHostAllowed: async () => undefined,
    log: () => undefined,
  };
  h.deps = deps;
});

const runTest = () =>
  TEST(
    new Request(`https://app.example.com/api/v1/datasources/${DS}/test`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
    }),
    { params: Promise.resolve({ id: DS }) },
  );

describe('datasource PATCH racing a connection test', () => {
  it('control: an undisturbed passing test activates the datasource', async () => {
    expect((await runTest()).status).toBe(200);
    expect(state).toMatchObject({ status: 'active', config_version: 3, last_error: null });
  });

  it('a PATCH (config_version 3 -> 4, pending) landing mid-test is not overwritten by the older test result', async () => {
    onServerVersion = () => {
      // The PATCH commits while the test session is open.
      state = { ...state, config_version: 4, status: 'pending', last_error: null };
    };
    const res = await runTest();
    expect(res.status).toBe(200); // the test itself ran against the old config and reports its own result
    expect(state).toMatchObject({ status: 'pending', config_version: 4, last_tested_at: null });
    const writes = fake.calls.filter((c) => c.table === 'noesis_datasources' && c.op === 'update');
    expect(writes.length).toBeGreaterThan(0);
    for (const w of writes) expect(w.filters).toContainEqual(['eq:config_version', 3]);
  });

  it('a failing test racing a PATCH also leaves the newer pending state untouched', async () => {
    onServerVersion = () => {
      state = { ...state, config_version: 4, status: 'pending', last_error: null };
      throw new Error('connection reset');
    };
    await runTest();
    expect(state).toMatchObject({ status: 'pending', config_version: 4, last_error: null });
  });
});
