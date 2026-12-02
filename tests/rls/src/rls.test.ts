import { randomBytes, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appendFileSync } from 'node:fs';
import { loadTestEnv } from './env';
import { USER_ID_FILE } from './user-ids';

const env = loadTestEnv();
const runId = randomUUID().slice(0, 8);
const BUCKET = 'noesis-lineage';
const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } } as const;

type Result = { data: unknown; error: { code?: string; message: string } | null };

const svc: SupabaseClient = createClient(env.url, env.secretKey, NO_SESSION);
const anon: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);

const userIds: string[] = [];
const storagePaths: string[] = [];
const lineageOwners: string[] = [];

type TestUser = { id: string; email: string };

function jsonBlob(): Blob {
  return new Blob([JSON.stringify({ run: runId })], { type: 'application/json' });
}

async function mkUser(tag: string): Promise<TestUser> {
  const email = `noesis-rls+${runId}-${tag}@example.com`;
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
  const { data, error } = await svc.auth.admin.generateLink({
    type: 'magiclink',
    email: user.email,
  });
  if (error || !data.properties?.hashed_token) {
    throw new Error(`generateLink failed: ${error?.message}`);
  }
  const client: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);
  const res = await client.auth.verifyOtp({
    token_hash: data.properties.hashed_token,
    type: 'magiclink',
  });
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
let ca: SupabaseClient;
let cb: SupabaseClient;
let cv: SupabaseClient;
let A: Fx;
let B: Fx;

beforeAll(async () => {
  a = await mkUser('a');
  b = await mkUser('b');
  v = await mkUser('v');
  c = await mkUser('c');
  [ca, cb, cv] = await Promise.all([sessionFor(a), sessionFor(b), sessionFor(v)]);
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
  for (const id of userIds) await step(`deleteUser ${id}`, () => svc.auth.admin.deleteUser(id));
  if (errs.length > 0) console.error(`[rls cleanup ${runId}] incomplete: ${errs.join(' | ')}`);
});

describe('positive controls', () => {
  it('a sees own rows in every policy table', async () => {
    for (const [table, col, key] of POLICY_TABLES) {
      const res = await ca.from(table).select('*').eq(col, A[key]);
      expect(res.error).toBeNull();
      expect((res.data ?? []).length, table).toBeGreaterThan(0);
    }
  });

  it('viewer v can read WS-A datasets and dashboards', async () => {
    expect((await cv.from('noesis_datasets').select('id').eq('id', A.dataset)).data).toHaveLength(
      1,
    );
    expect(
      (await cv.from('noesis_dashboards').select('id').eq('id', A.dashboard)).data,
    ).toHaveLength(1);
  });

  it('viewer membership query: filtered by user_id returns only own row; unfiltered also exposes the owner row', async () => {
    const own = await cv
      .from('noesis_workspace_members')
      .select('workspace_id, role, noesis_workspaces(name, slug)')
      .eq('user_id', v.id);
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);
    expect((own.data as unknown as { role: string }[])[0]?.role).toBe('viewer');
    // Pins why app queries must filter by user_id: the policy lets members see co-members.
    const all = await cv
      .from('noesis_workspace_members')
      .select('workspace_id, role')
      .eq('workspace_id', A.ws);
    expect(all.error).toBeNull();
    expect(all.data).toHaveLength(2);
  });

  it('owner can update workspace name', async () => {
    const res = await ca
      .from('noesis_workspaces')
      .update({ name: `RLS ${runId} ok` })
      .eq('id', A.ws)
      .select('name');
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1);
  });
});

describe('cross-workspace isolation (b vs WS-A)', () => {
  it('b sees 0 WS-A rows in every policy table', async () => {
    for (const [table, col, key] of POLICY_TABLES) {
      expect(visibleCount(await cb.from(table).select('*').eq(col, A[key])), table).toBe(0);
    }
    // Public reports are readable by anon only (column-limited); authenticated sees owned rows only.
    expect(
      visibleCount(await cb.from('noesis_lineage_reports').select('id').eq('id', A.pubReport)),
    ).toBe(0);
  });

  it('b cannot insert a dashboard into WS-A', async () => {
    expectDenied(
      await cb.from('noesis_dashboards').insert({ workspace_id: A.ws, name: 'evil', slug: 'evil' }),
    );
  });

  it('b cannot update or delete WS-A rows', async () => {
    const upd = await cb
      .from('noesis_datasets')
      .update({ name: 'pwned' })
      .eq('id', A.dataset)
      .select('id');
    expect(visibleCount(upd)).toBe(0);
    const del = await cb.from('noesis_dashboards').delete().eq('id', A.dashboard).select('id');
    expect(visibleCount(del)).toBe(0);
    const ws = await cb
      .from('noesis_workspaces')
      .update({ name: 'pwned' })
      .eq('id', A.ws)
      .select('id');
    expect(visibleCount(ws)).toBe(0);
    const { data } = await svc.from('noesis_datasets').select('name').eq('id', A.dataset).single();
    expect(data?.name).toBe('dset-a');
    expect(
      (await svc.from('noesis_dashboards').select('id').eq('id', A.dashboard)).data,
    ).toHaveLength(1);
  });

  it('b cannot add itself as a member of WS-A', async () => {
    expectDenied(
      await cb
        .from('noesis_workspace_members')
        .insert({ workspace_id: A.ws, user_id: b.id, role: 'owner' }),
    );
  });
});

describe('viewer cannot write', () => {
  it('v cannot insert datasets, dashboards or charts, nor change existing rows', async () => {
    expectDenied(
      await cv.from('noesis_datasets').insert({
        workspace_id: A.ws,
        datasource_id: A.datasource,
        name: 'x',
        source_kind: 'table',
        source_ref: 'public.t',
      }),
    );
    expectDenied(
      await cv.from('noesis_dashboards').insert({ workspace_id: A.ws, name: 'x', slug: 'x' }),
    );
    expectDenied(
      await cv.from('noesis_charts').insert({
        dashboard_id: A.dashboard,
        dataset_id: A.dataset,
        title: 'x',
        chart_type: 'bar',
        query_spec: {},
      }),
    );
    expect(
      visibleCount(
        await cv.from('noesis_datasets').update({ name: 'pwned' }).eq('id', A.dataset).select('id'),
      ),
    ).toBe(0);
    expect(
      visibleCount(await cv.from('noesis_dashboards').delete().eq('id', A.dashboard).select('id')),
    ).toBe(0);
    expect(
      visibleCount(
        await cv.from('noesis_workspaces').update({ name: 'pwned' }).eq('id', A.ws).select('id'),
      ),
    ).toBe(0);
    const { data } = await svc.from('noesis_datasets').select('name').eq('id', A.dataset).single();
    expect(data?.name).toBe('dset-a');
  });
});

describe('workspace privilege escalation', () => {
  it('owner cannot update plan, created_by or slug', async () => {
    expectDenied(
      await ca.from('noesis_workspaces').update({ plan: 'pro' }).eq('id', A.ws).select('id'),
    );
    expectDenied(
      await ca.from('noesis_workspaces').update({ created_by: b.id }).eq('id', A.ws).select('id'),
    );
    expectDenied(
      await ca.from('noesis_workspaces').update({ slug: 'x-y-z' }).eq('id', A.ws).select('id'),
    );
    const { data } = await svc
      .from('noesis_workspaces')
      .select('plan, created_by, slug')
      .eq('id', A.ws)
      .single();
    expect(data).toEqual({ plan: 'free', created_by: a.id, slug: `rls-${runId}-a` });
  });

  it('authenticated and anon cannot call noesis_create_workspace', async () => {
    const slug = `rls-${runId}-rpc`;
    for (const client of [cb, anon]) {
      const res = await client.rpc('noesis_create_workspace', {
        p_name: 'evil',
        p_slug: slug,
        p_owner: b.id,
      });
      expect(res.error).not.toBeNull();
      expect(res.error?.code === '42501' || res.error?.code?.startsWith('PGRST')).toBe(true);
    }
    expect((await svc.from('noesis_workspaces').select('id').eq('slug', slug)).data).toHaveLength(
      0,
    );
  });

  it('authenticated cannot insert workspaces or members directly', async () => {
    expectDenied(
      await cb
        .from('noesis_workspaces')
        .insert({ name: 'evil', slug: `rls-${runId}-direct`, created_by: b.id }),
    );
    expectDenied(
      await cb
        .from('noesis_workspace_members')
        .insert({ workspace_id: B.ws, user_id: v.id, role: 'owner' }),
    );
    expect(
      (await svc.from('noesis_workspaces').select('id').eq('slug', `rls-${runId}-direct`)).data,
    ).toHaveLength(0);
  });
});

describe('server-only and anonymous access', () => {
  it('server-only tables return 0 rows even to the WS-A owner', async () => {
    for (const table of SERVER_ONLY) {
      expect(visibleCount(await ca.from(table).select('*').limit(5)), table).toBe(0);
    }
  });

  it('anon gets 42501 or 0 rows on every noesis_ table (lineage needs explicit columns)', async () => {
    for (const table of ALL_TABLES) {
      const res = await anon.from(table).select('*').limit(50);
      {
        expect(visibleCount(res), table).toBe(0);
      }
    }
    const pub = await anon.from('noesis_lineage_reports').select('id').eq('id', A.pubReport);
    expect(pub.data).toHaveLength(1);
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
  it('anon and authenticated cannot list, download or upload', async () => {
    for (const [label, client] of [
      ['anon', anon],
      ['a', ca],
      ['b', cb],
    ] as const) {
      for (const folder of ['', 'reports', `reports/${a.id}`]) {
        const list = await client.storage.from(BUCKET).list(folder);
        expect(list.error ? [] : list.data, `${label} list '${folder}'`).toEqual([]);
      }
      const dl = await client.storage.from(BUCKET).download(A.path);
      expect(dl.error, `${label} download`).not.toBeNull();
      const evil = `reports/${a.id}/${runId}-evil-${label}.json`;
      storagePaths.push(evil);
      const up = await client.storage.from(BUCKET).upload(evil, jsonBlob(), {
        contentType: 'application/json',
      });
      expect(up.error, `${label} upload`).not.toBeNull();
    }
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
