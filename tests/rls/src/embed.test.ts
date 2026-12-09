import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, expectDeniedQuery, hasAppDb, mkRlsUser, svc, withAppUser, type Res as Result, type TestUser } from './helpers';

const runId = randomUUID().slice(0, 8);
const userIds: string[] = [];
const userEmails: string[] = [];

async function mkUser(tag: string): Promise<TestUser> {
  const u = await mkRlsUser(runId, `emb-${tag}`);
  userIds.push(u.id);
  userEmails.push(u.email);
  return u;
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
    p_slug: `rls-${runId}-${tag}`,
    p_owner: owner,
  });
  return (ok(res, `workspace ${tag}`) as { id: string }).id;
}

const DEMO_SRC = JSON.stringify({ schema: 'public', table: 'noesis_demo_orders' });
const PG_SRC = JSON.stringify({ schema: 'public', table: 'orders' });

type Fx = {
  ws: string;
  pgSource: string;
  demoSource: string;
  pgDataset: string;
  demoDataset: string;
  dashboard: string;
  chart: string;
  cacheKey: string;
  logId: number;
  dailyId: number;
};

async function mkFixtures(tag: string, ws: string): Promise<Fx> {
  const pgSource = ok(
    await svc
      .from('noesis_datasources')
      .insert({
        workspace_id: ws,
        name: `pg-${tag}`,
        type: 'postgres',
        secret_ciphertext: 'v1.dummy-ciphertext',
      })
      .select('id')
      .single(),
    'pg datasource',
  ).id as string;
  const demoSource = ok(
    await svc
      .from('noesis_datasources')
      .insert({ workspace_id: ws, name: `demo-${tag}`, type: 'demo' })
      .select('id')
      .single(),
    'demo datasource',
  ).id as string;
  const ds = (datasource: string, name: string, ref: string) =>
    svc
      .from('noesis_datasets')
      .insert({
        workspace_id: ws,
        datasource_id: datasource,
        name,
        source_kind: 'table',
        source_ref: ref,
        tenant_column: 'tenant_id',
        tenant_column_type: 'string',
        embeddable: true,
      })
      .select('id')
      .single();
  const pgDataset = ok(await ds(pgSource, `ds-pg-${tag}`, PG_SRC), 'pg dataset').id as string;
  const demoDataset = ok(await ds(demoSource, `ds-demo-${tag}`, DEMO_SRC), 'demo dataset').id as string;
  const dashboard = ok(
    await svc
      .from('noesis_dashboards')
      .insert({ workspace_id: ws, name: `dash-${tag}`, slug: `d-${tag}` })
      .select('id')
      .single(),
    'dashboard',
  ).id as string;
  const chart = ok(
    await svc
      .from('noesis_charts')
      .insert({
        workspace_id: ws,
        dashboard_id: dashboard,
        dataset_id: demoDataset,
        title: `c-${tag}`,
        chart_type: 'bar',
        query_spec: {},
      })
      .select('id')
      .single(),
    'chart',
  ).id as string;
  const cacheKey = `rls-${runId}-emb-${tag}`;
  ok(
    await svc
      .from('noesis_query_cache')
      .insert({
        cache_key: cacheKey,
        workspace_id: ws,
        dataset_id: demoDataset,
        datasource_id: demoSource,
        result: {},
        row_count: 0,
        byte_size: 2,
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      })
      .select('cache_key')
      .single(),
    'query_cache',
  );
  const logId = ok(
    await svc
      .from('noesis_query_log')
      .insert({
        workspace_id: ws,
        dataset_id: demoDataset,
        datasource_id: demoSource,
        source: 'console',
        status: 'ok',
        sql_hash: 'a'.repeat(64),
      })
      .select('id')
      .single(),
    'query_log',
  ).id as number;
  const dailyId = ok(
    await svc
      .from('noesis_query_log_daily')
      .insert({ workspace_id: ws, day: '2026-01-01', dataset_id: demoDataset, source: 'console', query_count: 1 })
      .select('id')
      .single(),
    'query_log_daily',
  ).id as number;
  return { ws, pgSource, demoSource, pgDataset, demoDataset, dashboard, chart, cacheKey, logId, dailyId };
}

/** Rows visible; the only tolerated error is 42501 (counts as 0). */
function visibleCount(res: Result): number {
  if (res.error) {
    expect(res.error.code, res.error.message).toBe('42501');
    return 0;
  }
  return (res.data as unknown[]).length;
}

function expectDenied(res: Result, what = ''): void {
  expect(res.error, `${what} should be denied`).not.toBeNull();
  expect(res.error?.code, `${what}: ${res.error?.message}`).toBe('42501');
}

function expectCode(res: Result, code: string, what = ''): void {
  expect(res.error, `${what} should fail with ${code}`).not.toBeNull();
  expect(res.error?.code, `${what}: ${res.error?.message}`).toBe(code);
}

let a: TestUser;
let ad: TestUser;
let ed: TestUser;
let v: TestUser;
let b: TestUser;
let x: TestUser;
let A: Fx;
let B: Fx;
let wsA: string;
let wsB: string;

beforeAll(async () => {
  [a, ad, ed, v, b, x] = await Promise.all(['a', 'ad', 'ed', 'v', 'b', 'x'].map((t) => mkUser(t))) as [
    TestUser,
    TestUser,
    TestUser,
    TestUser,
    TestUser,
    TestUser,
  ];
  wsA = await mkWorkspace('a', a.id);
  wsB = await mkWorkspace('b', b.id);
  for (const [u, role] of [
    [ad, 'admin'],
    [ed, 'editor'],
    [v, 'viewer'],
  ] as const) {
    ok(
      await svc
        .from('noesis_workspace_members')
        .insert({ workspace_id: wsA, user_id: u.id, role })
        .select('user_id')
        .single(),
      `member ${role}`,
    );
  }
  A = await mkFixtures('a', wsA);
  B = await mkFixtures('b', wsB);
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
  let wsIds: string[] = [];
  try {
    const { data } = await svc.from('noesis_workspaces').select('id').like('slug', `rls-${runId}-%`);
    wsIds = (data ?? []).map((r: { id: string }) => r.id);
  } catch (e) {
    errs.push(`ws lookup: ${String(e)}`);
  }
  if (wsIds.length > 0) {
    // Explicit order: charts -> datasets and datasets -> datasources are ON DELETE RESTRICT.
    await step('cache', () => svc.from('noesis_query_cache').delete().in('workspace_id', wsIds));
    await step('log', () => svc.from('noesis_query_log').delete().in('workspace_id', wsIds));
    await step('daily', () => svc.from('noesis_query_log_daily').delete().in('workspace_id', wsIds));
    await step('dashboards', () => svc.from('noesis_dashboards').delete().in('workspace_id', wsIds));
    await step('charts', () => svc.from('noesis_charts').delete().in('workspace_id', wsIds));
    await step('datasets', () => svc.from('noesis_datasets').delete().in('workspace_id', wsIds));
    await step('datasources', () => svc.from('noesis_datasources').delete().in('workspace_id', wsIds));
    await step('workspaces', () => svc.from('noesis_workspaces').delete().in('id', wsIds));
  }
  await step('users', async () => {
    await deleteRlsUsers(userIds, userEmails);
    return { error: null };
  });
  if (errs.length > 0) console.error(`[embed rls cleanup ${runId}] incomplete: ${errs.join(' | ')}`);
});

describe('select visibility & client write locks by membership under noesis_app', () => {
  it('anonymous users see no datasets, dashboards or charts and cannot write', async () => {
    for (const t of ['noesis_datasets', 'noesis_dashboards', 'noesis_charts'] as const) {
      expect(visibleCount(await anon.from(t).select('*').limit(50)), t).toBe(0);
    }
    expectDenied(await anon.from('noesis_datasets').insert({ workspace_id: A.ws, datasource_id: A.pgSource, name: 'x', source_kind: 'table', source_ref: PG_SRC }));
    expectDenied(await anon.from('noesis_dashboards').insert({ workspace_id: A.ws, name: 'x', slug: 'x' }));
    expectDenied(await anon.from('noesis_charts').insert({ workspace_id: A.ws, dashboard_id: A.dashboard, dataset_id: A.demoDataset, title: 'x', chart_type: 'bar', query_spec: {} }));
  });

  it.skipIf(!hasAppDb())('member roles read own workspace rows, b/x see 0, and client writes are denied', async () => {
    for (const u of [a, ad, ed, v]) {
      await withAppUser(u.id, async (client) => {
        const ds = await client.query('select id from public.noesis_datasets where workspace_id = $1', [A.ws]);
        expect(ds.rows.map((r: { id: string }) => r.id).sort()).toEqual([A.pgDataset, A.demoDataset].sort());
        const db = await client.query('select id from public.noesis_dashboards where id = $1', [A.dashboard]);
        expect(db.rows).toHaveLength(1);
        const ch = await client.query('select id from public.noesis_charts where id = $1', [A.chart]);
        expect(ch.rows).toHaveLength(1);
        await expect(client.query("update public.noesis_datasets set name = 'pwned' where id = $1", [A.pgDataset])).rejects.toMatchObject({ code: '42501' });
      });
    }
    for (const u of [b, x]) {
      await withAppUser(u.id, async (client) => {
        const ds = await client.query('select id from public.noesis_datasets where workspace_id = $1', [A.ws]);
        expect(ds.rows).toHaveLength(0);
      });
    }
  });
});

describe('server-only tables & functions are invisible to anon and noesis_app', () => {
  const SERVER_ONLY = [
    'noesis_datasources',
    'noesis_query_cache',
    'noesis_query_log',
    'noesis_query_log_daily',
    'noesis_demo_customers',
    'noesis_demo_orders',
  ] as const;

  it('positive control: the service role sees fixtures and demo seed data', async () => {
    for (const [t, col, val] of [
      ['noesis_datasources', 'id', A.pgSource],
      ['noesis_query_cache', 'cache_key', A.cacheKey],
      ['noesis_query_log', 'id', A.logId],
      ['noesis_query_log_daily', 'id', A.dailyId],
    ] as const) {
      const r = await svc.from(t).select('*').eq(col, val);
      expect(r.error, t).toBeNull();
      expect(r.data, t).toHaveLength(1);
    }
    for (const t of ['noesis_demo_customers', 'noesis_demo_orders']) {
      const r = await svc.from(t).select('tenant_id').eq('tenant_id', 'acme').limit(1);
      expect(r.error, t).toBeNull();
      expect(r.data, t).toHaveLength(1);
    }
  });

  it('anon reads 0 rows and cannot write to any server-only table', async () => {
    for (const t of SERVER_ONLY) {
      expect(visibleCount(await anon.from(t).select('*').limit(5)), t).toBe(0);
      expectDenied(await anon.from(t).insert({}), `anon insert ${t}`);
    }
  });

  it.skipIf(!hasAppDb())('noesis_app cannot read server-only tables and can evaluate noesis_is_member', async () => {
    await withAppUser(v.id, async (client) => {
      for (const t of SERVER_ONLY) {
        await expectDeniedQuery(client, `select * from public.${t} limit 1`);
      }
      const yes = await client.query<{ ok: boolean }>("select public.noesis_is_member($1, 'viewer') as ok", [A.ws]);
      expect(yes.rows[0]?.ok).toBe(true);
      const no = await client.query<{ ok: boolean }>("select public.noesis_is_member($1, 'editor') as ok", [A.ws]);
      expect(no.rows[0]?.ok).toBe(false);
    });
  });

  it('housekeeping functions and noesis_is_member are denied to anon over PostgREST', async () => {
    for (const [fn, args] of [
      ['noesis_purge_query_cache', { p_limit: 1 }],
      ['noesis_rollup_query_log', { p_keep_days: 7, p_max_days: 1 }],
      ['noesis_is_member', { ws: A.ws, min_role: 'viewer' }],
    ] as const) {
      const r = await anon.rpc(fn, args);
      expect(r.error, `anon ${fn}`).not.toBeNull();
    }
    const okRes = await svc.rpc('noesis_purge_query_cache', { p_limit: 1 });
    expect(okRes.error).toBeNull();
    expect(typeof okRes.data).toBe('number');
  });
});

describe('demo datasource pin trigger (service role bypasses RLS, not the trigger)', () => {
  const insertDemo = (ref: string, name: string) =>
    svc
      .from('noesis_datasets')
      .insert({
        workspace_id: A.ws,
        datasource_id: A.demoSource,
        name,
        source_kind: 'table',
        source_ref: ref,
      })
      .select('id')
      .single();

  const rejected = [
    ['pg_catalog.pg_proc (JSON)', JSON.stringify({ schema: 'pg_catalog', table: 'pg_proc' })],
    ['pg_catalog.pg_proc (dotted)', 'pg_catalog.pg_proc'],
    ['information_schema.columns', JSON.stringify({ schema: 'information_schema', table: 'columns' })],
    ['public.noesis_workspaces', JSON.stringify({ schema: 'public', table: 'noesis_workspaces' })],
    ['public.noesis_workspaces (dotted)', 'public.noesis_workspaces'],
    ['public.noesis_datasources', JSON.stringify({ schema: 'public', table: 'noesis_datasources' })],
    ['auth.users', JSON.stringify({ schema: 'auth', table: 'users' })],
    ['demo table in the wrong schema', JSON.stringify({ schema: 'pg_catalog', table: 'noesis_demo_orders' })],
    ['demo table name suffix', JSON.stringify({ schema: 'public', table: 'noesis_demo_orders2' })],
    ['demo table with injection suffix (dotted)', 'public.noesis_demo_orders; drop table x'],
    ['mixed-case schema', JSON.stringify({ schema: 'Public', table: 'noesis_demo_orders' })],
    ['mixed-case table', JSON.stringify({ schema: 'public', table: 'NOESIS_DEMO_ORDERS' })],
    ['not JSON', 'orders'],
    ['empty object', '{}'],
    ['JSON array', '["public","noesis_demo_orders"]'],
    ['JSON null', 'null'],
    ['quoted dotted', '"public.noesis_demo_orders"'],
  ] as const;

  it.each(rejected)('insert is rejected: %s', async (_label, ref) => {
    const r = await insertDemo(ref, `pin-${randomUUID().slice(0, 6)}`);
    expectDenied(r, `insert ${ref}`);
    expect(r.error?.message).toMatch(/demo datasource may only use the noesis demo tables/);
  });

  it('insert is accepted for the two demo tables (JSON and dotted forms)', async () => {
    for (const ref of [
      JSON.stringify({ schema: 'public', table: 'noesis_demo_orders' }),
      JSON.stringify({ schema: 'public', table: 'noesis_demo_customers' }),
      'public.noesis_demo_orders',
      'public.noesis_demo_customers',
    ]) {
      const r = await insertDemo(ref, `pin-ok-${randomUUID().slice(0, 6)}`);
      expect(r.error, ref).toBeNull();
    }
  });

  it('update to another table is rejected, and the stored source is unchanged', async () => {
    const bad = await svc
      .from('noesis_datasets')
      .update({ source_ref: JSON.stringify({ schema: 'pg_catalog', table: 'pg_proc' }) })
      .eq('id', A.demoDataset)
      .select('id');
    expectDenied(bad, 'update to pg_proc');
    const row = await svc.from('noesis_datasets').select('source_ref, version').eq('id', A.demoDataset).single();
    expect(row.data?.source_ref).toBe(DEMO_SRC);
  });

  it('moving a dataset from a postgres datasource to the demo datasource re-runs the pin', async () => {
    const r = await svc.from('noesis_datasets').update({ datasource_id: A.demoSource }).eq('id', A.pgDataset).select('id');
    expectDenied(r, 'repoint pg dataset to demo');
    const row = await svc.from('noesis_datasets').select('datasource_id').eq('id', A.pgDataset).single();
    expect(row.data?.datasource_id).toBe(A.pgSource);
  });

  it('a non-demo datasource is not pinned (control)', async () => {
    const r = await svc
      .from('noesis_datasets')
      .insert({
        workspace_id: A.ws,
        datasource_id: A.pgSource,
        name: `pin-ctl-${randomUUID().slice(0, 6)}`,
        source_kind: 'table',
        source_ref: JSON.stringify({ schema: 'pg_catalog', table: 'pg_proc' }),
      })
      .select('id')
      .single();
    expect(r.error).toBeNull();
  });

  it('a dataset that points at a datasource of another workspace is rejected', async () => {
    const r = await svc
      .from('noesis_datasets')
      .insert({
        workspace_id: A.ws,
        datasource_id: B.pgSource,
        name: 'cross',
        source_kind: 'table',
        source_ref: PG_SRC,
      })
      .select('id')
      .single();
    expectCode(r, '23503', 'cross-workspace datasource');
    const demoCross = await svc
      .from('noesis_datasets')
      .insert({
        workspace_id: A.ws,
        datasource_id: B.demoSource,
        name: 'cross-demo',
        source_kind: 'table',
        source_ref: DEMO_SRC,
      })
      .select('id')
      .single();
    expectCode(demoCross, '23503', 'cross-workspace demo datasource');
  });
});

describe('datasource constraints', () => {
  it('type is immutable in both directions (42501)', async () => {
    const toDemo = await svc.from('noesis_datasources').update({ type: 'demo' }).eq('id', A.pgSource).select('id');
    expectDenied(toDemo, 'postgres -> demo');
    const toPg = await svc.from('noesis_datasources').update({ type: 'postgres' }).eq('id', A.demoSource).select('id');
    expectDenied(toPg, 'demo -> postgres');
    const toMysql = await svc.from('noesis_datasources').update({ type: 'mysql' }).eq('id', A.pgSource).select('id');
    expectDenied(toMysql, 'postgres -> mysql');
    const rows = await svc.from('noesis_datasources').select('id, type').in('id', [A.pgSource, A.demoSource]);
    const types = Object.fromEntries((rows.data ?? []).map((r: { id: string; type: string }) => [r.id, r.type]));
    expect(types).toEqual({ [A.pgSource]: 'postgres', [A.demoSource]: 'demo' });
  });

  it('type immutability also holds when the update also fixes the secret (cannot launder a type change)', async () => {
    const r = await svc
      .from('noesis_datasources')
      .update({ type: 'demo', secret_ciphertext: null })
      .eq('id', A.pgSource)
      .select('id');
    expectDenied(r, 'postgres -> demo with secret cleared');
  });

  it('a no-op type write and other columns are still updatable (control)', async () => {
    const r = await svc
      .from('noesis_datasources')
      .update({ type: 'postgres', name: 'pg-a-renamed', config_version: 2 })
      .eq('id', A.pgSource)
      .select('id, config_version');
    expect(r.error).toBeNull();
    expect(r.data).toEqual([{ id: A.pgSource, config_version: 2 }]);
  });

  it('only one demo datasource per workspace (23505)', async () => {
    const r = await svc.from('noesis_datasources').insert({ workspace_id: A.ws, name: 'demo-2', type: 'demo' }).select('id').single();
    expectCode(r, '23505', 'second demo datasource');
  });

  it('secret presence follows the type (23514)', async () => {
    const pgNoSecret = await svc.from('noesis_datasources').insert({ workspace_id: A.ws, name: 'x1', type: 'postgres' }).select('id').single();
    expectCode(pgNoSecret, '23514', 'postgres without secret');
    const demoSecret = await svc
      .from('noesis_datasources')
      .insert({ workspace_id: B.ws, name: 'x2', type: 'demo', secret_ciphertext: 'v1.abc' })
      .select('id')
      .single();
    expectCode(demoSecret, '23514', 'demo with secret');
    const badFormat = await svc
      .from('noesis_datasources')
      .insert({ workspace_id: A.ws, name: 'x3', type: 'mysql', secret_ciphertext: 'plaintext-password' })
      .select('id')
      .single();
    expectCode(badFormat, '23514', 'plaintext secret format');
  });

  it('config_version must be >= 1 (23514)', async () => {
    const r = await svc.from('noesis_datasources').update({ config_version: 0 }).eq('id', A.pgSource).select('id');
    expectCode(r, '23514', 'config_version 0');
  });
});

describe('composite foreign keys keep rows inside one workspace', () => {
  const chart = (over: Record<string, unknown>) =>
    svc
      .from('noesis_charts')
      .insert({
        workspace_id: A.ws,
        dashboard_id: A.dashboard,
        dataset_id: A.demoDataset,
        title: 'fk',
        chart_type: 'bar',
        query_spec: {},
        ...over,
      })
      .select('id')
      .single();

  it('control: a same-workspace chart inserts', async () => {
    const r = await chart({ title: 'fk-ok' });
    expect(r.error).toBeNull();
  });

  it('chart in workspace B pointing at a dashboard of workspace A', async () => {
    expectCode(await chart({ workspace_id: B.ws, dataset_id: B.demoDataset }), '23503', 'dashboard of another workspace');
  });

  it('chart in workspace A pointing at a dataset of workspace B', async () => {
    expectCode(await chart({ dataset_id: B.demoDataset }), '23503', 'dataset of another workspace');
  });

  it('chart whose workspace_id disagrees with both parents', async () => {
    expectCode(await chart({ workspace_id: B.ws }), '23503', 'workspace mismatch');
  });

  it('chart workspace_id cannot be moved by an update', async () => {
    const r = await svc.from('noesis_charts').update({ workspace_id: B.ws }).eq('id', A.chart).select('id');
    expectCode(r, '23503', 'move chart to B');
  });

  it('chart dataset cannot be repointed to another workspace by an update', async () => {
    const r = await svc.from('noesis_charts').update({ dataset_id: B.demoDataset }).eq('id', A.chart).select('id');
    expectCode(r, '23503', 'repoint chart dataset');
  });

  it('query_cache rows cannot reference another workspace dataset or datasource', async () => {
    const base = { workspace_id: A.ws, result: {}, row_count: 0, expires_at: new Date(Date.now() + 60_000).toISOString() };
    const ds = await svc.from('noesis_query_cache').insert({ ...base, cache_key: `rls-${runId}-x1`, dataset_id: B.demoDataset }).select('cache_key').single();
    expectCode(ds, '23503', 'cache dataset cross-workspace');
    const src = await svc.from('noesis_query_cache').insert({ ...base, cache_key: `rls-${runId}-x2`, datasource_id: B.demoSource }).select('cache_key').single();
    expectCode(src, '23503', 'cache datasource cross-workspace');
  });

  it('other check constraints: chart type, source kind, embeddable, published spec, sql hash (23514)', async () => {
    expectCode(await chart({ chart_type: 'scatter' }), '23514', 'chart type');
    const sqlKind = await svc
      .from('noesis_datasets')
      .insert({ workspace_id: A.ws, datasource_id: A.pgSource, name: 'sql', source_kind: 'sql', source_ref: 'select 1' })
      .select('id')
      .single();
    expectCode(sqlKind, '23514', 'custom SQL datasets are rejected');
    const embeddable = await svc
      .from('noesis_datasets')
      .insert({ workspace_id: A.ws, datasource_id: A.pgSource, name: 'emb', source_kind: 'table', source_ref: PG_SRC, embeddable: true })
      .select('id')
      .single();
    expectCode(embeddable, '23514', 'embeddable without tenant column');
    const tenantType = await svc
      .from('noesis_datasets')
      .insert({ workspace_id: A.ws, datasource_id: A.pgSource, name: 'tt', source_kind: 'table', source_ref: PG_SRC, tenant_column: 't', tenant_column_type: 'float' })
      .select('id')
      .single();
    expectCode(tenantType, '23514', 'tenant column type');
    const ttl = await svc.from('noesis_datasets').update({ cache_ttl_seconds: 86401 }).eq('id', A.pgDataset).select('id');
    expectCode(ttl, '23514', 'cache ttl');
    const published = await svc.from('noesis_dashboards').update({ status: 'published' }).eq('id', A.dashboard).select('id');
    expectCode(published, '23514', 'published without spec');
    const hash = await svc
      .from('noesis_query_log')
      .insert({ workspace_id: A.ws, source: 'console', status: 'ok', sql_hash: 'not-a-hash' })
      .select('id')
      .single();
    expectCode(hash, '23514', 'sql_hash format');
  });

  it('a dataset referenced by a chart cannot be deleted (restrict)', async () => {
    const r = await svc.from('noesis_datasets').delete().eq('id', A.demoDataset).select('id');
    expectCode(r, '23503', 'delete dataset with chart');
  });

  it('deleting a dashboard cascades to its charts', async () => {
    const dash = ok(
      await svc.from('noesis_dashboards').insert({ workspace_id: A.ws, name: 'tmp', slug: 'tmp-cascade' }).select('id').single(),
      'tmp dashboard',
    ).id as string;
    const c = await chart({ dashboard_id: dash, title: 'tmp' });
    expect(c.error).toBeNull();
    expect((await svc.from('noesis_dashboards').delete().eq('id', dash)).error).toBeNull();
    const left = await svc.from('noesis_charts').select('id').eq('dashboard_id', dash);
    expect(left.data).toHaveLength(0);
  });
});

describe('dataset version bump trigger', () => {
  it('bumps on definition changes and not on renames', async () => {
    const before = await svc.from('noesis_datasets').select('version').eq('id', A.pgDataset).single();
    const v0 = before.data?.version as number;
    const rename = await svc.from('noesis_datasets').update({ name: 'ds-pg-a' }).eq('id', A.pgDataset).select('version').single();
    expect(rename.data?.version).toBe(v0);
    const dims = await svc
      .from('noesis_datasets')
      .update({ dimensions: [{ name: 'region', label: 'Region', column: 'region', type: 'string' }] })
      .eq('id', A.pgDataset)
      .select('version')
      .single();
    expect(dims.data?.version).toBe(v0 + 1);
    const tenant = await svc.from('noesis_datasets').update({ tenant_column: 'org_id' }).eq('id', A.pgDataset).select('version').single();
    expect(tenant.data?.version).toBe(v0 + 2);
  });
});

describe('noesis_demo_reader (needs NOESIS_DEMO_DATABASE_URL and CA from apps/web/.env.local)', () => {
  // The demo role URL and CA live in apps/web/.env.local (same file the app reads); never printed.
  const webEnv = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web', '.env.local');
  if (existsSync(webEnv)) process.loadEnvFile(webEnv);
  const url = process.env.NOESIS_DEMO_DATABASE_URL;
  const ca = (process.env.NOESIS_DEMO_DATABASE_CA_PEM ?? '').replace(/\\n/g, '\n');

  type PgClient = {
    connect(): Promise<void>;
    query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
    end(): Promise<void>;
  };

  async function connect(): Promise<PgClient> {
    const here = dirname(fileURLToPath(import.meta.url));
    const req = createRequire(join(here, '..', '..', '..', 'packages', 'query-engine', 'package.json'));
    const pg = req('pg') as { Client: new (o: { connectionString: string; ssl?: { ca: string; rejectUnauthorized: boolean } }) => PgClient };
    const c = new pg.Client({ connectionString: url as string, ssl: { ca, rejectUnauthorized: true } });
    await c.connect();
    return c;
  }

  it.skipIf(!url || !ca.includes('BEGIN CERTIFICATE'))('reads the two demo tables only and cannot write', async () => {
    const c = await connect();
    try {
      const who = await c.query('select current_user as u');
      expect(who.rows[0]?.u).toBe('noesis_demo_reader');
      expect(Number((await c.query('select count(*)::int as n from public.noesis_demo_orders')).rows[0]?.n)).toBeGreaterThan(0);
      expect(Number((await c.query('select count(*)::int as n from public.noesis_demo_customers')).rows[0]?.n)).toBeGreaterThan(0);
      for (const t of ['noesis_workspaces', 'noesis_datasources', 'noesis_query_log', 'noesis_workspace_members']) {
        await expect(c.query(`select 1 from public.${t} limit 1`)).rejects.toMatchObject({ code: '42501' });
      }
      await expect(c.query("insert into public.noesis_demo_orders (tenant_id) values ('evil')")).rejects.toMatchObject({});
      await expect(c.query("update public.noesis_demo_orders set status = 'x'")).rejects.toMatchObject({});
      await expect(c.query('delete from public.noesis_demo_orders')).rejects.toMatchObject({});
      await expect(c.query('create table public.noesis_evil (x int)')).rejects.toMatchObject({});
    } finally {
      await c.end();
    }
  });
});
