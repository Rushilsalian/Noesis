import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encryptSecret, generateKey, loadKeyring } from '@noesis/query-engine/secrets';
import { makeFakeService, type Call, type Reply } from '../../../../lib/server/lineage/test-fakes';

const h = vi.hoisted(() => ({ service: null as unknown }));
vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => h.service }));

import { GET } from './route';
import { runHousekeeping } from './housekeeping';

const DS = '44444444-4444-4444-8444-444444444444';
const WS = '55555555-5555-4555-8555-555555555555';
const K1 = generateKey(1);
const K2 = generateKey(2);
const oldCipher = encryptSecret(
  'hunter2',
  { datasourceId: DS, workspaceId: WS },
  loadKeyring({ NOESIS_ENCRYPTION_KEY: K1 }),
);

let replies: (c: Call) => Reply;
let fake: ReturnType<typeof makeFakeService>;
const req = (auth?: string) =>
  new Request('https://app.example.com/api/cron/embed-housekeeping', {
    headers: auth ? { authorization: auth } : {},
  });
const ok = () => GET(req('Bearer super-secret-value'));

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('CRON_SECRET', 'super-secret-value');
  vi.stubEnv('NOESIS_ENCRYPTION_KEY', K2);
  vi.stubEnv('NOESIS_ENCRYPTION_KEY_PREVIOUS', '');
  replies = () => ({});
  fake = makeFakeService((c) => replies(c));
  fake.rpc.mockResolvedValue({ data: 0, error: null });
  h.service = fake.client;
});
afterEach(() => vi.unstubAllEnvs());

describe('GET /api/cron/embed-housekeeping', () => {
  it('401 without or with a wrong secret, and no DB work', async () => {
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req('Bearer wrong'))).status).toBe(401);
    vi.stubEnv('CRON_SECRET', '');
    expect((await GET(req('Bearer '))).status).toBe(401);
    expect(fake.rpc).not.toHaveBeenCalled();
    expect(fake.calls).toHaveLength(0);
  });

  it('returns counts from purge and rollup, batching purge until a short batch', async () => {
    fake.rpc.mockImplementation(async (name: string) => {
      if (name === 'noesis_purge_query_cache') {
        const n = fake.rpc.mock.calls.filter((c) => c[0] === name).length;
        return { data: n === 1 ? 5000 : 120, error: null };
      }
      return { data: 42, error: null };
    });
    const res = await ok();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      cachePurged: 5120,
      logRolledUp: 42,
      secretsRotated: 0,
      rotationEnabled: false,
      failed: [],
    });
    expect(fake.rpc).toHaveBeenCalledWith('noesis_rollup_query_log', { p_keep_days: 7, p_max_days: 3 });
    expect(fake.calls).toHaveLength(0);
  });

  it('purges rate limit windows with defaults, repeating only while full, at most 5 calls', async () => {
    fake.rpc.mockImplementation(async (name: string) => ({
      data: name === 'noesis_purge_rate_limits' ? 200_000 : 0,
      error: null,
    }));
    const res = await ok();
    const calls = fake.rpc.mock.calls.filter((c) => c[0] === 'noesis_purge_rate_limits');
    expect(calls).toHaveLength(5);
    expect(calls[0]).toEqual(['noesis_purge_rate_limits']);
    expect(await res.json()).toMatchObject({ rateLimitsPurged: 1_000_000, failed: [] });

    fake.rpc.mockClear();
    let n = 0;
    fake.rpc.mockImplementation(async (name: string) => ({
      data: name === 'noesis_purge_rate_limits' ? (n++ === 0 ? 200_000 : 15) : 0,
      error: null,
    }));
    await ok();
    expect(fake.rpc.mock.calls.filter((c) => c[0] === 'noesis_purge_rate_limits')).toHaveLength(2);
  });

  it('a failing rate limit purge is reported and the other steps still run', async () => {
    fake.rpc.mockImplementation(async (name: string) =>
      name === 'noesis_purge_rate_limits' ? { data: null, error: { message: 'boom' } } : { data: 3, error: null },
    );
    const res = await ok();
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ rateLimitsPurged: 0, logRolledUp: 3, failed: ['rateLimitPurge'] });
  });

  it('stops purging when the time budget is spent', async () => {
    fake.rpc.mockResolvedValue({ data: 5000, error: null });
    let t = 0;
    const r = await runHousekeeping(() => (t += 10_000));
    const purges = fake.rpc.mock.calls.filter((c) => c[0] === 'noesis_purge_query_cache').length;
    expect(purges).toBeGreaterThan(0);
    expect(purges).toBeLessThan(5);
    expect(r.failed).toEqual([]);
  });

  it('partial failure: other steps still run, status 500, failed step named, no detail logged', async () => {
    fake.rpc.mockImplementation(async (name: string) =>
      name === 'noesis_purge_query_cache'
        ? { data: null, error: { message: 'boom secret-detail' } }
        : { data: 7, error: null },
    );
    const res = await ok();
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ cachePurged: 0, logRolledUp: 7, failed: ['cachePurge'] });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-detail');
  });

  it('rotates old-key rows, guarded on old ciphertext, and audits the count only', async () => {
    vi.stubEnv('NOESIS_ENCRYPTION_KEY_PREVIOUS', K1);
    replies = (c) => {
      if (c.table === 'noesis_datasources' && c.op === 'select')
        return {
          data: [
            { id: DS, workspace_id: WS, secret_ciphertext: oldCipher, secret_key_version: 1 },
            { id: 'x', workspace_id: WS, secret_ciphertext: null, secret_key_version: 1 },
          ],
        };
      if (c.table === 'noesis_datasources' && c.op === 'update') return { data: [{ id: DS }] };
      return {};
    };
    const res = await ok();
    expect(await res.json()).toMatchObject({ secretsRotated: 1, secretsSkipped: 0, rotationEnabled: true });
    const sel = fake.ops('noesis_datasources', 'select')[0];
    expect(sel?.filters).toContainEqual(['lt:secret_key_version', 2]);
    const [upd] = fake.ops('noesis_datasources', 'update');
    expect(upd?.filters).toContainEqual(['eq:id', DS]);
    expect(upd?.filters).toContainEqual(['eq:secret_ciphertext', oldCipher]);
    const v = upd?.values as { secret_ciphertext: string; secret_key_version: number };
    expect(v.secret_key_version).toBe(2);
    expect(v.secret_ciphertext.startsWith('v2.')).toBe(true);
    expect(v.secret_ciphertext).not.toBe(oldCipher);
    const audit = fake.ops('noesis_audit_log', 'insert')[0];
    expect(JSON.stringify(audit?.values)).not.toContain('hunter2');
    expect((audit?.values as { metadata: { count: number } }).metadata.count).toBe(1);
  });

  it('counts a row as skipped when the guarded update matches nothing, and does not audit', async () => {
    vi.stubEnv('NOESIS_ENCRYPTION_KEY_PREVIOUS', K1);
    replies = (c) => {
      if (c.table === 'noesis_datasources' && c.op === 'select')
        return { data: [{ id: DS, workspace_id: WS, secret_ciphertext: oldCipher, secret_key_version: 1 }] };
      if (c.op === 'update') return { data: [] };
      return {};
    };
    const body = await (await ok()).json();
    expect(body).toMatchObject({ secretsRotated: 0, secretsSkipped: 1 });
    expect(fake.ops('noesis_audit_log', 'insert')).toHaveLength(0);
  });

  it('skips rows that fail to decrypt (wrong binding) without failing the run', async () => {
    vi.stubEnv('NOESIS_ENCRYPTION_KEY_PREVIOUS', K1);
    replies = (c) =>
      c.table === 'noesis_datasources' && c.op === 'select'
        ? {
            data: [
              {
                id: DS,
                workspace_id: '66666666-6666-4666-8666-666666666666',
                secret_ciphertext: oldCipher,
                secret_key_version: 1,
              },
            ],
          }
        : {};
    const res = await ok();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ secretsRotated: 0, secretsSkipped: 1, failed: [] });
    expect(fake.ops('noesis_datasources', 'update')).toHaveLength(0);
  });

  it('pages by id so undecryptable rows cannot starve later rows, and reports the exact remaining count', async () => {
    vi.stubEnv('NOESIS_ENCRYPTION_KEY_PREVIOUS', K1);
    const bad = Array.from({ length: 200 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      workspace_id: '66666666-6666-4666-8666-666666666666', // wrong binding: never decrypts
      secret_ciphertext: oldCipher,
      secret_key_version: 1,
    }));
    const good = { id: DS, workspace_id: WS, secret_ciphertext: oldCipher, secret_key_version: 1 };
    replies = (c) => {
      if (c.table === 'noesis_datasources' && c.op === 'select') {
        if (c.columns === 'id') return { data: null, count: 200 };
        const cursor = c.filters.find(([k]) => k === 'gt:id')?.[1];
        return { data: cursor === undefined ? bad : [good] };
      }
      if (c.table === 'noesis_datasources' && c.op === 'update') return { data: [{ id: DS }] };
      return {};
    };
    const body = await (await ok()).json();
    expect(body).toMatchObject({ secretsRotated: 1, secretsSkipped: 200, secretsRemaining: 200 });
    const pages = fake.ops('noesis_datasources', 'select').filter((c) => c.columns !== 'id');
    expect(pages).toHaveLength(2);
    expect(pages[1]?.filters).toContainEqual(['gt:id', bad[199]?.id]);
  });

  it('never rotates without the previous key', async () => {
    await ok();
    expect(fake.ops('noesis_datasources', 'select')).toHaveLength(0);
  });
});
