import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, expectDeniedQuery, hasAppDb, mkRlsUser, svc, withAppUser, type Res as Result, type TestUser } from './helpers';

const runId = randomUUID().slice(0, 8);
const BUCKET = 'noesis-lineage';

const userIds: string[] = [];
const userEmails: string[] = [];
const storagePaths: string[] = [];
const lineageOwners: string[] = [];

function jsonBlob(): Blob {
  return new Blob([JSON.stringify({ run: runId })], { type: 'application/json' });
}

async function mkUser(tag: string): Promise<TestUser> {
  const u = await mkRlsUser(runId, tag);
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

type Fx = {
  ws: string;
  datasource: string;
  dataset: string;
  dashboard: string;
  chart: string;
  privReport: string;
  pubReport: string;
  path: string;
};

async function mkFixtures(tag: string, ws: string, owner: string): Promise<Fx> {
  const datasource = ok(
    await svc
      .from('noesis_datasources')
      .insert({
        workspace_id: ws,
        name: `ds-${tag}`,
        type: 'postgres',
        secret_ciphertext: 'v1.dummy-ciphertext',
      })
      .select('id')
      .single(),
    'datasource',
  ).id as string;
  const dataset = ok(
    await svc
      .from('noesis_datasets')
      .insert({
        workspace_id: ws,
        datasource_id: datasource,
        name: `dset-${tag}`,
        source_kind: 'table',
        source_ref: 'public.t',
        tenant_column: 'tenant_id',
      })
      .select('id')
      .single(),
    'dataset',
  ).id as string;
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
        dataset_id: dataset,
        title: `c-${tag}`,
        chart_type: 'bar',
        query_spec: {},
      })
      .select('id')
      .single(),
    'chart',
  ).id as string;
  ok(
    await svc
      .from('noesis_query_log')
      .insert({ workspace_id: ws, source: 'console', status: 'ok' })
      .select('id')
      .single(),
    'query_log',
  );
  ok(
    await svc
      .from('noesis_api_keys')
      .insert({ workspace_id: ws, name: 'k', key_prefix: `nk_${randomBytes(4).toString('hex')}`, key_hash: randomBytes(32).toString('hex') })
      .select('id')
      .single(),
    'api_key',
  );
  ok(
    await svc
      .from('noesis_usage_events')
      .insert({ workspace_id: ws, event_type: 't' })
      .select('id')
      .single(),
    'usage',
  );
  ok(
    await svc
      .from('noesis_audit_log')
      .insert({ workspace_id: ws, action: 't' })
      .select('id')
      .single(),
    'audit',
  );
  ok(
    await svc
      .from('noesis_query_cache')
      .insert({
        cache_key: `rls-${runId}-${tag}`,
        workspace_id: ws,
        result: {},
        row_count: 0,
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      })
      .select('cache_key')
      .single(),
    'query_cache',
  );
  lineageOwners.push(owner);
  const privId = randomUUID();
  const pubId = randomUUID();
  const path = `reports/${owner}/${privId}.json`;
  const pubPath = `reports/${owner}/${pubId}.json`;
  const slug = (suffix: string) => `RLS${runId}${tag}${suffix}`.padEnd(22, 'x');
  const privReport = ok(
    await svc
      .from('noesis_lineage_reports')
      .insert({
        id: privId,
        owner_id: owner,
        workspace_id: ws,
        title: `priv-${tag}`,
        storage_path: path,
        visibility: 'private',
        share_slug: slug('priv'),
      })
      .select('id')
      .single(),
    'private report',
  ).id as string;
  const pubReport = ok(
    await svc
      .from('noesis_lineage_reports')
      .insert({
        id: pubId,
        owner_id: owner,
        workspace_id: ws,
        title: `pub-${tag}`,
        storage_path: pubPath,
        visibility: 'public',
        share_slug: slug('pub'),
        status: 'ready',
        size_bytes: 10,
        sha256: 'a'.repeat(64),
      })
      .select('id')
      .single(),
    'public report',
  ).id as string;
  storagePaths.push(path);
  const up = await svc.storage.from(BUCKET).upload(path, jsonBlob(), {
    contentType: 'application/json',
  });
  if (up.error) throw new Error(`fixture storage upload failed: ${up.error.message}`);
  return { ws, datasource, dataset, dashboard, chart, privReport, pubReport, path };
}

/** Rows visible; the only tolerated error is 42501 (counts as 0). */
function visibleCount(res: Result): number {
  if (res.error) {
    expect(res.error.code).toBe('42501');
    return 0;
  }
  return (res.data as unknown[]).length;
}

function expectDenied(res: Result): void {
  expect(res.error).not.toBeNull();
  expect(res.error?.code).toBe('42501');
}

const POLICY_TABLES = [
  ['noesis_workspaces', 'id', 'ws'],
  ['noesis_workspace_members', 'workspace_id', 'ws'],
  ['noesis_datasets', 'id', 'dataset'],
  ['noesis_dashboards', 'id', 'dashboard'],
  ['noesis_charts', 'id', 'chart'],
  ['noesis_lineage_reports', 'id', 'privReport'],
] as const;

const SERVER_ONLY = [
  'noesis_api_keys',
  'noesis_datasources',
  'noesis_query_cache',
  'noesis_query_log',
  'noesis_usage_events',
  'noesis_audit_log',
  'noesis_atlas_sources',
  'noesis_atlas_micromarkets',
  'noesis_atlas_projects',
  'noesis_atlas_transactions',
  'noesis_atlas_ingest_runs',
] as const;

const ALL_TABLES = [
  'noesis_workspaces',
  'noesis_workspace_members',
  'noesis_datasets',
  'noesis_dashboards',
  'noesis_charts',
  'noesis_lineage_reports',
  ...SERVER_ONLY,
] as const;

let a: TestUser;
let b: TestUser;
let v: TestUser;
let c: TestUser;
let A: Fx;
let B: Fx;

beforeAll(async () => {
  a = await mkUser('a');
  b = await mkUser('b');
  v = await mkUser('v');
  c = await mkUser('c');
  const wsA = await mkWorkspace('a', a.id);
  ok(
    await svc
      .from('noesis_workspace_members')
      .insert({ workspace_id: wsA, user_id: v.id, role: 'viewer' })
      .select('user_id')
      .single(),
    'viewer member',
  );
  const wsB = await mkWorkspace('b', b.id);
  A = await mkFixtures('a', wsA, a.id);
  B = await mkFixtures('b', wsB, b.id);
});

afterAll(async () => {
  const errs: string[] = [];
  const step = async (
    name: string,
    fn: () => PromiseLike<{ error: { message: string } | null }>,
  ) => {
    try {
      const { error } = await fn();
      if (error) errs.push(`${name}: ${error.message}`);
    } catch (e) {
      errs.push(`${name}: ${String(e)}`);
    }
  };
  if (storagePaths.length > 0) {
    await step('storage', () => svc.storage.from(BUCKET).remove(storagePaths));
  }
  if (lineageOwners.length > 0) {
    await step('lineage', () =>
      svc.from('noesis_lineage_reports').delete().in('owner_id', lineageOwners),
    );
  }
  let wsIds: string[] = [];
  try {
    const { data } = await svc
      .from('noesis_workspaces')
      .select('id')
      .like('slug', `rls-${runId}-%`);
    wsIds = (data ?? []).map((r: { id: string }) => r.id);
  } catch (e) {
    errs.push(`ws lookup: ${String(e)}`);
  }
  if (wsIds.length > 0) {
    // Explicit order: datasets/datasources use ON DELETE RESTRICT.
    await step('dashboards', () =>
      svc.from('noesis_dashboards').delete().in('workspace_id', wsIds),
    );
    await step('datasets', () => svc.from('noesis_datasets').delete().in('workspace_id', wsIds));
    await step('datasources', () =>
      svc.from('noesis_datasources').delete().in('workspace_id', wsIds),
    );
    await step('workspaces', () => svc.from('noesis_workspaces').delete().in('id', wsIds));
  }
  await step('users', async () => {
    await deleteRlsUsers(userIds, userEmails);
    return { error: null };
  });
  if (errs.length > 0) console.error(`[rls cleanup ${runId}] incomplete: ${errs.join(' | ')}`);
});

describe('noesis_app positive controls, cross-workspace isolation, and role checks', () => {
  it.skipIf(!hasAppDb())('a sees own rows, viewer reads datasets/dashboards, owner updates name only, and b sees 0', async () => {
    await withAppUser(a.id, async (client) => {
      for (const [table, col, key] of POLICY_TABLES) {
        const res = await client.query(`select * from public.${table} where ${col} = $1`, [A[key]]);
        expect(res.rows.length, table).toBeGreaterThan(0);
      }
      const upd = await client.query('update public.noesis_workspaces set name = $1 where id = $2 returning name', [
        `RLS ${runId} ok`,
        A.ws,
      ]);
      expect(upd.rows).toHaveLength(1);
      await expectDeniedQuery(client, "update public.noesis_workspaces set plan = 'pro' where id = $1", [A.ws]);
      for (const table of SERVER_ONLY) {
        await expectDeniedQuery(client, `select * from public.${table} limit 1`);
      }
    });

    await withAppUser(v.id, async (client) => {
      const ds = await client.query('select id from public.noesis_datasets where id = $1', [A.dataset]);
      expect(ds.rows).toHaveLength(1);
      await expect(
        client.query("insert into public.noesis_dashboards (workspace_id, name, slug) values ($1, 'x', 'x')", [A.ws]),
      ).rejects.toMatchObject({ code: '42501' });
    });

    await withAppUser(b.id, async (client) => {
      for (const [table, col, key] of POLICY_TABLES) {
        const res = await client.query(`select * from public.${table} where ${col} = $1`, [A[key]]);
        expect(res.rows, table).toHaveLength(0);
      }
      const ownB = await client.query('select id from public.noesis_workspaces where id = $1', [B.ws]);
      expect(ownB.rows).toHaveLength(1);
    });
  });
});

describe('server-only and anonymous access', () => {
  it('anon cannot call noesis_create_workspace', async () => {
    const slug = `rls-${runId}-rpc`;
    const res = await anon.rpc('noesis_create_workspace', {
      p_name: 'evil',
      p_slug: slug,
      p_owner: b.id,
    });
    expect(res.error).not.toBeNull();
    expect(res.error?.code === '42501' || res.error?.code?.startsWith('PGRST')).toBe(true);
    expect((await svc.from('noesis_workspaces').select('id').eq('slug', slug)).data).toHaveLength(0);
  });

  it('anon gets 42501 on every noesis_ table (incl. noesis_lineage_reports in Phase 5.2)', async () => {
    for (const table of ALL_TABLES) {
      const res = await anon.from(table).select('*').limit(50);
      expect(visibleCount(res), table).toBe(0);
    }
    expectDenied(await anon.from('noesis_lineage_reports').select('id').eq('id', A.pubReport));
  });

  it('anon cannot write', async () => {
    expectDenied(
      await anon.from('noesis_dashboards').insert({ workspace_id: A.ws, name: 'x', slug: 'x' }),
    );
    expectDenied(
      await anon.from('noesis_workspaces').insert({ name: 'x', slug: `rls-${runId}-anon` }),
    );
  });
});

describe('storage bucket noesis-lineage', () => {
  it('anon cannot list, download or upload', async () => {
    for (const folder of ['', 'reports', `reports/${a.id}`]) {
      const list = await anon.storage.from(BUCKET).list(folder);
      expect(list.error ? [] : list.data, `anon list '${folder}'`).toEqual([]);
    }
    const dl = await anon.storage.from(BUCKET).download(A.path);
    expect(dl.error, 'anon download').not.toBeNull();
    const evil = `reports/${a.id}/${runId}-evil-anon.json`;
    storagePaths.push(evil);
    const up = await anon.storage.from(BUCKET).upload(evil, jsonBlob(), {
      contentType: 'application/json',
    });
    expect(up.error, 'anon upload').not.toBeNull();
    const listed = await svc.storage.from(BUCKET).list(`reports/${a.id}`);
    const names = (listed.data ?? []).map((o) => o.name);
    expect(names.filter((n) => n.includes('evil'))).toEqual([]);
    expect(names).toContain(A.path.split('/').pop());
  });
});

describe('workspace cap', () => {
  it('11 concurrent creations for one owner: 10 succeed, 1 gets P0001 noesis_workspace_limit', async () => {
    const results = await Promise.all(
      Array.from({ length: 11 }, (_, i) =>
        svc.rpc('noesis_create_workspace', {
          p_name: `RLS ${runId} cap ${i}`,
          p_slug: `rls-${runId}-cap-${i}`,
          p_owner: c.id,
        }),
      ),
    );
    const failed = results.filter((r) => r.error);
    expect(results.filter((r) => !r.error)).toHaveLength(10);
    expect(failed).toHaveLength(1);
    expect(failed[0]?.error?.code).toBe('P0001');
    expect(failed[0]?.error?.message).toContain('noesis_workspace_limit');
    const { count } = await svc
      .from('noesis_workspace_members')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', c.id)
      .eq('role', 'owner');
    expect(count).toBe(10);
  });
});
