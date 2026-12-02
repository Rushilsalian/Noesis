import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadTestEnv } from './env';
import { USER_ID_FILE } from './user-ids';

/**
 * Phase 3 (Embed SDK) RLS, privilege and constraint tests against the dev project.
 * Spec: docs/specs/embed-sdk.md sections 4 and 10. Covers noesis_api_keys, noesis_embed_origins,
 * noesis_rate_limits and the functions noesis_embed_authorize, noesis_rate_limit_hit and
 * noesis_purge_rate_limits (migrations 20261202000400 / 20261202000500).
 *
 * Everything created lives in workspaces with slug `rls-<runId>-*` (removed in afterAll, global
 * teardown fails the run otherwise) or in noesis_rate_limits under hashes derived from the runId.
 * Only noesis_ objects are touched.
 */

const env = loadTestEnv();
const runId = randomUUID().slice(0, 8);
const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } } as const;

type Err = { code?: string; message: string } | null;
type Result = { data: unknown; error: Err };

const svc: SupabaseClient = createClient(env.url, env.secretKey, NO_SESSION);
const anon: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);

const userIds: string[] = [];
type TestUser = { id: string; email: string };

async function mkUser(tag: string): Promise<TestUser> {
  const email = `noesis-rls+${runId}-sdk-${tag}@example.com`;
  const { data, error } = await svc.auth.admin.createUser({
    email,
    email_confirm: true,
    app_metadata: { noesis_test: true },
  });
  if (error || !data.user) throw new Error(`createUser ${tag} failed: ${error?.message}`);
  userIds.push(data.user.id);
  appendFileSync(USER_ID_FILE, `${data.user.id}\n`);
  return { id: data.user.id, email };
}

async function sessionFor(user: TestUser): Promise<SupabaseClient> {
  const { data, error } = await svc.auth.admin.generateLink({ type: 'magiclink', email: user.email });
  if (error || !data.properties?.hashed_token) throw new Error(`generateLink failed: ${error?.message}`);
  const client: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);
  const res = await client.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: 'magiclink' });
  if (res.error || !res.data.session) throw new Error(`verifyOtp failed: ${res.error?.message}`);
  return client;
}

function ok<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error || res.data === null || res.data === undefined) {
    throw new Error(`fixture ${what} failed: ${res.error?.message}`);
  }
  return res.data as NonNullable<T>;
}

async function mkWorkspace(tag: string, owner: string): Promise<string> {
  const res = await svc.rpc('noesis_create_workspace', {
    p_name: `RLS ${runId} ${tag}`,
    p_slug: `rls-${runId}-sdk-${tag}`,
    p_owner: owner,
  });
  return (ok(res, `workspace ${tag}`) as { id: string }).id;
}

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const rlKeys: string[] = []; // every noesis_rate_limits bucket key this run may have created
const rlKey = (label: string): string => {
  const k = sha(`rls-${runId}-${label}`);
  rlKeys.push(k);
  return k;
};

let keyN = 0;
const keyRow = (ws: string, over: Record<string, unknown> = {}) => {
  keyN += 1;
  return {
    workspace_id: ws,
    name: `k${keyN}`,
    key_prefix: `nk_${randomBytes(4).toString('hex')}`,
    key_hash: sha(`${runId}-key-${keyN}-${randomBytes(4).toString('hex')}`),
    ...over,
  };
};

function expectDenied(res: Result, what: string): void {
  expect(res.error, `${what} should be denied`).not.toBeNull();
  expect(res.error?.code, `${what}: ${res.error?.message}`).toBe('42501');
}
function expectCode(res: Result, code: string, what: string): void {
  expect(res.error, `${what} should fail with ${code}`).not.toBeNull();
  expect(res.error?.code, `${what}: ${res.error?.message}`).toBe(code);
}

let a: TestUser;
let b: TestUser;
let x: TestUser;
let ca: SupabaseClient; // owner of workspace A
let cb: SupabaseClient; // owner of workspace B
let cx: SupabaseClient; // authenticated, member of nothing
let wsA: string;
let wsB: string;
let wsC: string; // caps and constraint playground
let keyA: { id: string; key_hash: string; key_prefix: string };
let originA: { id: string };
let dashPub: string; // published dashboard in A
let dashDraft: string; // draft dashboard in A
let dashB: string; // published dashboard in B
const SPEC = { id: 'x', note: 'rls fixture' };
const ORIGIN_A = 'https://app-a.example.com';
const ORIGIN_B = 'https://app-b.example.com';

beforeAll(async () => {
  [a, b, x] = (await Promise.all(['a', 'b', 'x'].map((t) => mkUser(t)))) as [TestUser, TestUser, TestUser];
  [ca, cb, cx] = (await Promise.all([a, b, x].map((u) => sessionFor(u)))) as [
    SupabaseClient,
    SupabaseClient,
    SupabaseClient,
  ];
  wsA = await mkWorkspace('a', a.id);
  wsB = await mkWorkspace('b', b.id);
  wsC = await mkWorkspace('c', b.id);

  keyA = ok(await svc.from('noesis_api_keys').insert(keyRow(wsA)).select('id, key_hash, key_prefix').single(), 'key A');
  originA = ok(
    await svc.from('noesis_embed_origins').insert({ workspace_id: wsA, origin: ORIGIN_A }).select('id').single(),
    'origin A',
  );
  ok(await svc.from('noesis_embed_origins').insert({ workspace_id: wsB, origin: ORIGIN_B }).select('id').single(), 'origin B');
  const mkDash = async (ws: string, tag: string, published: boolean) =>
    ok(
      await svc
        .from('noesis_dashboards')
        .insert({
          workspace_id: ws,
          name: `dash-${tag}`,
          slug: `d-${tag}`,
          status: published ? 'published' : 'draft',
          ...(published ? { published_spec: SPEC, published_version: 3, published_at: new Date().toISOString() } : {}),
        })
        .select('id')
        .single(),
      `dashboard ${tag}`,
    ).id as string;
  dashPub = await mkDash(wsA, 'pub', true);
  dashDraft = await mkDash(wsA, 'draft', false);
  dashB = await mkDash(wsB, 'b', true);
  ok(
    await svc
      .from('noesis_rate_limits')
      .insert({ bucket_key: rlKey('fixture'), window_start: new Date().toISOString(), hits: 1 })
      .select('bucket_key')
      .single(),
    'rate limit row',
  );
});

afterAll(async () => {
  const errs: string[] = [];
  const step = async (name: string, fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    try {
      const { error } = await fn();
      if (error) errs.push(`${name}: ${error.message}`);
    } catch (e) {
      errs.push(`${name}: ${String(e)}`);
    }
  };
  await step('rate limits', () => svc.from('noesis_rate_limits').delete().in('bucket_key', rlKeys));
  let wsIds: string[] = [];
  try {
    const { data } = await svc.from('noesis_workspaces').select('id').like('slug', `rls-${runId}-%`);
    wsIds = (data ?? []).map((r: { id: string }) => r.id);
  } catch (e) {
    errs.push(`ws lookup: ${String(e)}`);
  }
  if (wsIds.length > 0) {
    // api_keys and embed_origins cascade with the workspace.
    await step('dashboards', () => svc.from('noesis_dashboards').delete().in('workspace_id', wsIds));
    await step('workspaces', () => svc.from('noesis_workspaces').delete().in('id', wsIds));
  }
  for (const id of userIds) await step(`deleteUser ${id}`, () => svc.auth.admin.deleteUser(id));
  if (errs.length > 0) console.error(`[embed-sdk rls cleanup ${runId}] incomplete: ${errs.join(' | ')}`);
});

// Clients are created in beforeAll: resolve them lazily, inside each test.
const WHO = ['anon', 'workspace A owner', 'workspace B owner', 'authenticated non-member'] as const;
const clientOf = (who: (typeof WHO)[number]): SupabaseClient =>
  ({ anon, 'workspace A owner': ca, 'workspace B owner': cb, 'authenticated non-member': cx })[who];
const clients = (): [string, SupabaseClient][] => WHO.map((w) => [w, clientOf(w)]);

describe('server-only tables are invisible and immutable for client roles', () => {
  const tables = [
    { table: 'noesis_api_keys', insert: () => keyRow(wsA), idCol: 'id', id: () => keyA.id, upd: { name: 'hacked' } },
    {
      table: 'noesis_embed_origins',
      insert: () => ({ workspace_id: wsA, origin: 'https://evil.example.com' }),
      idCol: 'id',
      id: () => originA.id,
      upd: { origin: 'https://evil.example.com' },
    },
    {
      table: 'noesis_rate_limits',
      insert: () => ({ bucket_key: rlKey('denied-insert'), window_start: new Date().toISOString(), hits: 1 }),
      idCol: 'bucket_key',
      id: () => rlKeys[0] as string,
      upd: { hits: 999 },
    },
  ] as const;

  for (const t of tables) {
    for (const who of WHO) {
      it(`${t.table}: ${who} cannot select, insert, update or delete`, async () => {
        const client = clientOf(who);
        expectDenied(await client.from(t.table).select('*'), `${who} select ${t.table}`);
        expectDenied(await client.from(t.table).select('*').eq(t.idCol, t.id()), `${who} select by id`);
        expectDenied(await client.from(t.table).insert(t.insert() as Record<string, unknown>), `${who} insert ${t.table}`);
        expectDenied(await client.from(t.table).update(t.upd).eq(t.idCol, t.id()), `${who} update ${t.table}`);
        expectDenied(await client.from(t.table).delete().eq(t.idCol, t.id()), `${who} delete ${t.table}`);
      });
    }
    it(`${t.table}: the service role still reads the fixture unchanged (allowed access for the right role)`, async () => {
      const res = await svc.from(t.table).select('*').eq(t.idCol, t.id());
      expect(res.error).toBeNull();
      expect(res.data).toHaveLength(1);
      if (t.table === 'noesis_api_keys') expect((res.data as { name: string }[])[0]?.name).toBe('k1');
      if (t.table === 'noesis_embed_origins') expect((res.data as { origin: string }[])[0]?.origin).toBe(ORIGIN_A);
      if (t.table === 'noesis_rate_limits') expect((res.data as { hits: number }[])[0]?.hits).toBe(1);
    });
  }

  it('no client role holds any privilege on the three tables (information_schema via PostgREST is not exposed, so probe by operation)', async () => {
    // TRUNCATE, REFERENCES and TRIGGER cannot be probed over PostgREST; the revoke-all in the
    // migration is verified through the denied select/insert/update/delete above.
    for (const [, client] of clients()) {
      for (const table of ['noesis_api_keys', 'noesis_embed_origins', 'noesis_rate_limits']) {
        const res = await client.from(table).select('*', { count: 'exact', head: true });
        expect(res.error, `${table} head count should be denied`).not.toBeNull();
      }
    }
  });
});

describe('functions are service-role only', () => {
  const calls: [string, Record<string, unknown>][] = [
    ['noesis_embed_authorize', { p_workspace_id: randomUUID(), p_dashboard_id: randomUUID(), p_api_key_id: randomUUID(), p_origin: ORIGIN_A }],
    ['noesis_rate_limit_hit', { p_keys: [sha('x')], p_limits: [10], p_window_seconds: 60 }],
    ['noesis_purge_rate_limits', { p_limit: 1, p_max_batches: 1 }],
  ];
  for (const [fn, args] of calls) {
    for (const who of WHO) {
      it(`${fn}: ${who} cannot execute`, async () => {
        const client = clientOf(who);
        expectDenied(await client.rpc(fn, args), `${who} rpc ${fn}`);
      });
    }
  }
  it('the real workspace-A authorize inputs are also denied for a workspace-A owner (no data path)', async () => {
    expectDenied(
      await ca.rpc('noesis_embed_authorize', {
        p_workspace_id: wsA,
        p_dashboard_id: dashPub,
        p_api_key_id: keyA.id,
        p_origin: ORIGIN_A,
      }),
      'owner authorize',
    );
  });
  it('the trigger functions are not executable by client roles either', async () => {
    for (const fn of ['noesis_api_keys_active_cap', 'noesis_embed_origins_cap', 'noesis_embed_workspace_immutable']) {
      for (const [who, client] of clients()) {
        const res = await client.rpc(fn, {});
        expect(res.error, `${who} ${fn}`).not.toBeNull();
        expect(['42501', 'PGRST202'], `${who} ${fn}: ${res.error?.message}`).toContain(res.error?.code);
      }
    }
  });
});

describe('api key constraints', () => {
  it('scopes: default is embed:mint; empty, duplicate, unknown or 2-D scopes are rejected', async () => {
    const good = ok(await svc.from('noesis_api_keys').insert(keyRow(wsC)).select('id, scopes').single(), 'default scopes');
    expect(good.scopes).toEqual(['embed:mint']);
    for (const scopes of [[], ['embed:mint', 'embed:mint'], ['embed:admin'], ['embed:mint', 'embed:admin'], ['*']]) {
      expectCode(await svc.from('noesis_api_keys').insert(keyRow(wsC, { scopes })), '23514', `scopes ${JSON.stringify(scopes)}`);
    }
    expectCode(
      await svc.from('noesis_api_keys').update({ scopes: ['embed:admin'] }).eq('id', good.id),
      '23514',
      'update scopes',
    );
    await svc.from('noesis_api_keys').delete().eq('id', good.id);
  });

  it('key_prefix and key_hash formats and key_hash uniqueness are enforced', async () => {
    expectCode(await svc.from('noesis_api_keys').insert(keyRow(wsC, { key_prefix: 'nk_short' })), '23514', 'short prefix');
    expectCode(await svc.from('noesis_api_keys').insert(keyRow(wsC, { key_prefix: 'xx_abcdefgh' })), '23514', 'bad prefix');
    expectCode(await svc.from('noesis_api_keys').insert(keyRow(wsC, { key_hash: 'ABC' })), '23514', 'bad hash');
    expectCode(await svc.from('noesis_api_keys').insert(keyRow(wsC, { key_hash: sha('x').toUpperCase() })), '23514', 'uppercase hash');
    expectCode(await svc.from('noesis_api_keys').insert(keyRow(wsC, { key_hash: keyA.key_hash })), '23505', 'duplicate hash');
  });

  it('workspace_id is immutable on api keys and allowed origins', async () => {
    const k = ok(await svc.from('noesis_api_keys').insert(keyRow(wsC)).select('id').single(), 'key');
    expectCode(await svc.from('noesis_api_keys').update({ workspace_id: wsB }).eq('id', k.id), '23514', 'move key');
    const o = ok(
      await svc.from('noesis_embed_origins').insert({ workspace_id: wsC, origin: 'https://immutable.example.com' }).select('id').single(),
      'origin',
    );
    expectCode(await svc.from('noesis_embed_origins').update({ workspace_id: wsB }).eq('id', o.id), '23514', 'move origin');
    // Writing the same workspace id is a no-op, not an error.
    expect((await svc.from('noesis_api_keys').update({ workspace_id: wsC }).eq('id', k.id)).error).toBeNull();
    await svc.from('noesis_api_keys').delete().eq('id', k.id);
    await svc.from('noesis_embed_origins').delete().eq('id', o.id);
  });

  it('allowed origin format: https hosts, http only for localhost/127.0.0.1, no paths, wildcards or uppercase', async () => {
    const bad = [
      'http://example.com',
      'https://example.com/',
      'https://example.com/path',
      'https://*.example.com',
      'https://EXAMPLE.com',
      'ftp://example.com',
      'https://example.com?x=1',
      'javascript:alert(1)',
      '',
      'null',
    ];
    for (const origin of bad) {
      expectCode(await svc.from('noesis_embed_origins').insert({ workspace_id: wsC, origin }), '23514', `origin ${origin}`);
    }
    for (const origin of ['https://good.example.com:8443', 'http://localhost:3000', 'http://127.0.0.1']) {
      const r = await svc.from('noesis_embed_origins').insert({ workspace_id: wsC, origin }).select('id').single();
      expect(r.error, origin).toBeNull();
      await svc.from('noesis_embed_origins').delete().eq('id', (r.data as { id: string }).id);
    }
    expectCode(
      await svc.from('noesis_embed_origins').insert({ workspace_id: wsA, origin: ORIGIN_A }),
      '23505',
      'duplicate origin in one workspace',
    );
  });

  it('the same origin may exist in two workspaces (isolation is per workspace)', async () => {
    const r = await svc.from('noesis_embed_origins').insert({ workspace_id: wsC, origin: ORIGIN_A }).select('id').single();
    expect(r.error).toBeNull();
    await svc.from('noesis_embed_origins').delete().eq('id', (r.data as { id: string }).id);
  });
});

describe('caps', () => {
  it('at most 20 active API keys per workspace; revoked keys do not count; un-revoking at the cap fails', async () => {
    const ws = wsC;
    const rows = Array.from({ length: 20 }, () => keyRow(ws));
    const ins = await svc.from('noesis_api_keys').insert(rows).select('id');
    expect(ins.error).toBeNull();
    const ids = (ins.data as { id: string }[]).map((r) => r.id);
    expect(ids).toHaveLength(20);
    expectCode(await svc.from('noesis_api_keys').insert(keyRow(ws)), '23514', 'key 21');
    // Another workspace is not affected.
    const other = await svc.from('noesis_api_keys').insert(keyRow(wsB)).select('id').single();
    expect(other.error).toBeNull();
    // Revoke one, then the 21st fits.
    expect((await svc.from('noesis_api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', ids[0]!)).error).toBeNull();
    const replacement = await svc.from('noesis_api_keys').insert(keyRow(ws)).select('id').single();
    expect(replacement.error).toBeNull();
    // Back at 20 active: un-revoking the revoked key must be refused.
    expectCode(await svc.from('noesis_api_keys').update({ revoked_at: null }).eq('id', ids[0]!), '23514', 'un-revoke at cap');
    // A revoked row can still be inserted at the cap (it is not active).
    const revokedInsert = await svc
      .from('noesis_api_keys')
      .insert(keyRow(ws, { revoked_at: new Date().toISOString() }))
      .select('id')
      .single();
    expect(revokedInsert.error).toBeNull();
    await svc.from('noesis_api_keys').delete().eq('workspace_id', ws);
    await svc.from('noesis_api_keys').delete().eq('id', (other.data as { id: string }).id);
  });

  it('concurrent inserts cannot race past the 20-key cap', async () => {
    const ws = wsC;
    await svc.from('noesis_api_keys').insert(Array.from({ length: 18 }, () => keyRow(ws)));
    const results = await Promise.all(Array.from({ length: 6 }, () => svc.from('noesis_api_keys').insert(keyRow(ws)).select('id')));
    const okCount = results.filter((r) => !r.error).length;
    const failed = results.filter((r) => r.error);
    expect(okCount).toBe(2);
    for (const f of failed) expect(f.error?.code).toBe('23514');
    const count = await svc.from('noesis_api_keys').select('id', { count: 'exact', head: true }).eq('workspace_id', ws).is('revoked_at', null);
    expect(count.count).toBe(20);
    await svc.from('noesis_api_keys').delete().eq('workspace_id', ws);
  });

  it('at most 20 allowed origins per workspace, also under concurrency', async () => {
    const ws = wsC;
    const origins = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) => ({ workspace_id: ws, origin: `https://o${from + i}.example.com` }));
    expect((await svc.from('noesis_embed_origins').insert(origins(0, 18))).error).toBeNull();
    const results = await Promise.all(
      origins(100, 6).map((o) => svc.from('noesis_embed_origins').insert(o).select('id')),
    );
    expect(results.filter((r) => !r.error)).toHaveLength(2);
    for (const f of results.filter((r) => r.error)) expect(f.error?.code).toBe('23514');
    expectCode(await svc.from('noesis_embed_origins').insert({ workspace_id: ws, origin: 'https://o999.example.com' }), '23514', 'origin 21');
    // Another workspace is unaffected.
    const o = await svc.from('noesis_embed_origins').insert({ workspace_id: wsB, origin: 'https://other-ws.example.com' }).select('id').single();
    expect(o.error).toBeNull();
    await svc.from('noesis_embed_origins').delete().eq('workspace_id', ws);
    await svc.from('noesis_embed_origins').delete().eq('id', (o.data as { id: string }).id);
  });
});

describe('noesis_embed_authorize', () => {
  type Row = { status: string; published_spec: unknown; published_version: number | null };
  const authz = async (over: Partial<Record<'ws' | 'dash' | 'key' | 'origin', string | null>> = {}): Promise<Row> => {
    const args = {
      p_workspace_id: over.ws ?? wsA,
      p_dashboard_id: over.dash ?? dashPub,
      p_api_key_id: over.key ?? keyA.id,
      p_origin: 'origin' in over ? over.origin : ORIGIN_A,
    };
    const res = await svc.rpc('noesis_embed_authorize', args);
    expect(res.error, JSON.stringify(res.error)).toBeNull();
    const rows = res.data as Row[];
    expect(rows, 'always exactly one row').toHaveLength(1);
    return rows[0] as Row;
  };

  it('ok returns the published spec and version', async () => {
    expect(await authz()).toEqual({ status: 'ok', published_spec: SPEC, published_version: 3 });
  });

  it('origin_not_allowed: unknown, other workspace, null, empty, different case or trailing slash', async () => {
    for (const origin of ['https://evil.example.com', ORIGIN_B, null, '', ORIGIN_A.toUpperCase(), `${ORIGIN_A}/`, ` ${ORIGIN_A}`]) {
      const r = await authz({ origin });
      expect(r, String(origin)).toEqual({ status: 'origin_not_allowed', published_spec: null, published_version: null });
    }
  });

  it('not_found: draft, missing, or another workspace dashboard (even with a bad origin)', async () => {
    for (const dash of [dashDraft, randomUUID(), dashB]) {
      expect((await authz({ dash })).status).toBe('not_found');
      expect((await authz({ dash, origin: 'https://evil.example.com' })).status).toBe('not_found');
    }
  });

  it('key_revoked: unknown key, key of another workspace, revoked key, and it outranks every other failure', async () => {
    const keyB = ok(await svc.from('noesis_api_keys').insert(keyRow(wsB)).select('id').single(), 'key B');
    const revoked = ok(
      await svc.from('noesis_api_keys').insert(keyRow(wsA, { revoked_at: new Date().toISOString() })).select('id').single(),
      'revoked key',
    );
    for (const key of [randomUUID(), keyB.id, revoked.id]) {
      expect((await authz({ key })).status, 'valid everything else').toBe('key_revoked');
      expect((await authz({ key, dash: dashDraft, origin: 'https://evil.example.com' })).status, 'everything else wrong').toBe('key_revoked');
      expect((await authz({ key, dash: randomUUID() })).status).toBe('key_revoked');
    }
    // Revoking the live key flips an otherwise ok request, within one call.
    const live = ok(await svc.from('noesis_api_keys').insert(keyRow(wsA)).select('id').single(), 'live key');
    expect((await authz({ key: live.id })).status).toBe('ok');
    expect((await svc.from('noesis_api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', live.id)).error).toBeNull();
    expect((await authz({ key: live.id })).status).toBe('key_revoked');
    await svc.from('noesis_api_keys').delete().in('id', [keyB.id, revoked.id, live.id]);
  });

  it('a workspace id that does not own the key or dashboard never authorizes (cross-tenant ids)', async () => {
    expect((await authz({ ws: wsB })).status).toBe('key_revoked'); // key A is not in workspace B
    expect((await authz({ ws: randomUUID() })).status).toBe('key_revoked');
  });

  it('unpublishing after mint is not_found, and the spec switches on republish', async () => {
    const d = ok(
      await svc
        .from('noesis_dashboards')
        .insert({ workspace_id: wsA, name: 'flip', slug: 'd-flip', status: 'published', published_spec: { v: 1 }, published_version: 1 })
        .select('id')
        .single(),
      'flip dashboard',
    ).id as string;
    expect(await authz({ dash: d })).toMatchObject({ status: 'ok', published_spec: { v: 1 }, published_version: 1 });
    expect((await svc.from('noesis_dashboards').update({ status: 'draft' }).eq('id', d)).error).toBeNull();
    expect((await authz({ dash: d })).status).toBe('not_found');
    expect(
      (await svc.from('noesis_dashboards').update({ status: 'published', published_spec: { v: 2 }, published_version: 2 }).eq('id', d)).error,
    ).toBeNull();
    expect(await authz({ dash: d })).toMatchObject({ status: 'ok', published_spec: { v: 2 }, published_version: 2 });
  });
});

describe('noesis_rate_limit_hit', () => {
  const hit = (keys: string[], limits: number[], window = 3600) =>
    svc.rpc('noesis_rate_limit_hit', { p_keys: keys, p_limits: limits, p_window_seconds: window });
  type Verdict = { allowed: boolean; retry_after_s: number };

  /** Avoid straddling a fixed-window boundary in the middle of a counting test. */
  async function awayFromBoundary(window = 3600): Promise<void> {
    const left = window - ((Date.now() / 1000) % window);
    if (left < 8) await new Promise((r) => setTimeout(r, (left + 1) * 1000));
  }

  it('counts one per call and flips to denied past the limit; denied hits are still counted', async () => {
    await awayFromBoundary();
    const k = rlKey('seq');
    const seen: boolean[] = [];
    for (let i = 0; i < 5; i += 1) {
      const r = await hit([k], [3]);
      expect(r.error).toBeNull();
      seen.push((r.data as Verdict[])[0]!.allowed);
    }
    expect(seen).toEqual([true, true, true, false, false]);
    const row = await svc.from('noesis_rate_limits').select('hits').eq('bucket_key', k);
    expect((row.data as { hits: number }[]).reduce((n, r) => n + r.hits, 0)).toBe(5);
  });

  it('is atomic under 20 concurrent calls: exactly `limit` are allowed and the counter is exactly 20', async () => {
    await awayFromBoundary();
    const k = rlKey('concurrent');
    const results = await Promise.all(Array.from({ length: 20 }, () => hit([k], [7])));
    for (const r of results) expect(r.error).toBeNull();
    const allowed = results.filter((r) => (r.data as Verdict[])[0]!.allowed).length;
    expect(allowed).toBe(7);
    const row = await svc.from('noesis_rate_limits').select('hits').eq('bucket_key', k);
    expect((row.data as { hits: number }[]).reduce((n, r) => n + r.hits, 0)).toBe(20);
  });

  it('20 concurrent two-key calls (opposite order) neither deadlock nor lose a count', async () => {
    await awayFromBoundary();
    const [k1, k2] = [rlKey('pair-1'), rlKey('pair-2')];
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? hit([k1, k2], [100, 100]) : hit([k2, k1], [100, 100]))),
    );
    for (const r of results) expect(r.error, JSON.stringify(r.error)).toBeNull();
    const rows = await svc.from('noesis_rate_limits').select('bucket_key, hits').in('bucket_key', [k1, k2]);
    for (const row of rows.data as { bucket_key: string; hits: number }[]) expect(row.hits).toBe(20);
  });

  it('with several keys, the call is denied when any one of them is over its own limit', async () => {
    await awayFromBoundary();
    const [narrow, wide] = [rlKey('narrow'), rlKey('wide')];
    expect((await hit([narrow, wide], [1, 100])).data).toEqual([expect.objectContaining({ allowed: true })]);
    const second = (await hit([narrow, wide], [1, 100])).data as Verdict[];
    expect(second[0]!.allowed).toBe(false);
    const third = (await hit([wide], [100])).data as Verdict[];
    expect(third[0]!.allowed).toBe(true);
  });

  it('retry_after_s is between 1 and the window length', async () => {
    const r = (await hit([rlKey('retry')], [1], 60)).data as Verdict[];
    expect(r[0]!.retry_after_s).toBeGreaterThanOrEqual(1);
    expect(r[0]!.retry_after_s).toBeLessThanOrEqual(60);
  });

  it('rejects invalid arguments with 22023 and writes nothing', async () => {
    const good = sha('good');
    const cases: [string, string[], number[], number][] = [
      ['no keys', [], [], 60],
      ['five keys', [1, 2, 3, 4, 5].map((i) => sha(String(i))), [1, 1, 1, 1, 1], 60],
      ['length mismatch', [good], [1, 2], 60],
      ['window 0', [good], [1], 0],
      ['window 3601', [good], [1], 3601],
      ['non-hex key', ['not-a-hash'], [1], 60],
      ['uppercase key', [good.toUpperCase()], [1], 60],
      ['short key', [good.slice(1)], [1], 60],
      ['limit 0', [good], [0], 60],
      ['negative limit', [good], [-1], 60],
      ['duplicate keys', [good, good], [1, 1], 60],
    ];
    for (const [name, keys, limits, window] of cases) {
      expectCode(await hit(keys, limits, window), '22023', name);
    }
    const left = await svc.from('noesis_rate_limits').select('bucket_key').eq('bucket_key', good);
    expect(left.data).toEqual([]);
  });

  it('the table refuses malformed keys and hits < 1 even for the service role', async () => {
    expectCode(
      await svc.from('noesis_rate_limits').insert({ bucket_key: 'nope', window_start: new Date().toISOString(), hits: 1 }),
      '23514',
      'bad key',
    );
    expectCode(
      await svc.from('noesis_rate_limits').insert({ bucket_key: rlKey('zero'), window_start: new Date().toISOString(), hits: 0 }),
      '23514',
      'zero hits',
    );
  });
});

describe('noesis_purge_rate_limits', () => {
  const old = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

  it('deletes windows older than one hour, keeps recent ones, and returns the number deleted', async () => {
    const stale = [rlKey('stale-1'), rlKey('stale-2'), rlKey('stale-3')];
    const fresh = rlKey('fresh');
    ok(
      await svc
        .from('noesis_rate_limits')
        .insert([
          ...stale.map((bucket_key, i) => ({ bucket_key, window_start: old(2 + i), hits: 1 })),
          { bucket_key: fresh, window_start: old(0.5), hits: 1 },
        ])
        .select('bucket_key'),
      'stale rows',
    );
    // Other stale rows from unrelated runs may exist: loop until ours are gone, never more than 50 calls.
    let total = 0;
    for (let i = 0; i < 50; i += 1) {
      const r = await svc.rpc('noesis_purge_rate_limits', {});
      expect(r.error).toBeNull();
      total += r.data as number;
      const left = await svc.from('noesis_rate_limits').select('bucket_key').in('bucket_key', stale);
      if ((left.data ?? []).length === 0) break;
    }
    expect(total).toBeGreaterThanOrEqual(3);
    expect((await svc.from('noesis_rate_limits').select('bucket_key').in('bucket_key', stale)).data).toEqual([]);
    expect((await svc.from('noesis_rate_limits').select('bucket_key').eq('bucket_key', fresh)).data).toHaveLength(1);
  });

  it('is bounded: one batch of size 1 deletes at most one row; out-of-range arguments are clamped, not errors', async () => {
    const stale = [rlKey('b-1'), rlKey('b-2')];
    ok(
      await svc
        .from('noesis_rate_limits')
        .insert(stale.map((bucket_key) => ({ bucket_key, window_start: old(5), hits: 1 })))
        .select('bucket_key'),
      'stale rows',
    );
    const one = await svc.rpc('noesis_purge_rate_limits', { p_limit: 1, p_max_batches: 1 });
    expect(one.error).toBeNull();
    expect(one.data).toBe(1);
    for (const args of [
      { p_limit: 0, p_max_batches: 0 },
      { p_limit: -5, p_max_batches: 1000 },
      { p_limit: null, p_max_batches: null },
    ]) {
      const r = await svc.rpc('noesis_purge_rate_limits', args);
      expect(r.error, JSON.stringify(args)).toBeNull();
      expect(typeof r.data).toBe('number');
    }
    // Finish cleaning our own rows.
    for (let i = 0; i < 50; i += 1) {
      await svc.rpc('noesis_purge_rate_limits', {});
      const left = await svc.from('noesis_rate_limits').select('bucket_key').in('bucket_key', stale);
      if ((left.data ?? []).length === 0) break;
    }
  }, 180_000);
});
