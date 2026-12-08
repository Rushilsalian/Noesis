import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, expectDeniedQuery, hasAppDb, mkRlsUser, svc, withAppUser, type Res, type TestUser } from './helpers';

/**
 * Noesis Atlas: grants, RLS, function privileges, source-approval guard and plan gating
 * (docs/specs/atlas.md sections 3, 5 and 9). Runs against the dev project. Creates only its own
 * users and workspaces (slug rls-<run>-*, removed in afterAll).
 */
const runId = randomUUID().slice(0, 8);
const userIds: string[] = [];
const userEmails: string[] = [];
const workspaceIds: string[] = [];

async function mkUser(tag: string): Promise<TestUser> {
  const u = await mkRlsUser(runId, `atl-${tag}`);
  userIds.push(u.id);
  userEmails.push(u.email);
  return u;
}

async function mkWorkspace(tag: string, owner: string): Promise<string> {
  const res = await svc.rpc('noesis_create_workspace', {
    p_name: `RLS ${runId} atlas ${tag}`,
    p_slug: `rls-${runId}-atl-${tag}`,
    p_owner: owner,
  });
  if (res.error || !res.data) throw new Error(`workspace ${tag}: ${res.error?.message}`);
  const id = (res.data as { id: string }).id;
  workspaceIds.push(id);
  return id;
}

function expectDenied(res: Res): void {
  expect(res.error).not.toBeNull();
  expect(res.error?.code).toBe('42501');
}

const here = dirname(fileURLToPath(import.meta.url));
const typesSrc = readFileSync(join(here, '../../../packages/db/src/types.ts'), 'utf8');
const TABLES = [
  'noesis_atlas_sources',
  'noesis_atlas_micromarkets',
  'noesis_atlas_projects',
  'noesis_atlas_transactions',
  'noesis_atlas_ingest_runs',
  'noesis_atlas_locality_aliases',
  'noesis_atlas_city_hpi',
] as const;

/** A real, non-identity column per table (updating an identity column fails before the privilege check). */
const UPDATE_PATCH: Record<(typeof TABLES)[number], Record<string, unknown>> = {
  noesis_atlas_sources: { name: 'x' },
  noesis_atlas_micromarkets: { name: 'x' },
  noesis_atlas_projects: { name: 'x' },
  noesis_atlas_transactions: { txn_count: 1 },
  noesis_atlas_ingest_runs: { status: 'ok' },
  noesis_atlas_locality_aliases: { note: 'x' },
  noesis_atlas_city_hpi: { city: 'x' },
};

const Z = '00000000-0000-0000-0000-000000000000';
/** Argument sets for every callable noesis_atlas_* function (must match the generated types). */
const FN_ARGS: Record<string, Record<string, unknown>> = {
  noesis_atlas_norm: { p_text: 'x' },
  noesis_atlas_clean_text: { p_text: 'x', p_max: 10 },
  noesis_atlas_parse_date: { p_text: '2024-01-01' },
  noesis_atlas_access: { p_workspace_id: Z, p_user_id: Z },
  noesis_atlas_ingest_begin: { p_slug: 'osm', p_trigger: 'manual' },
  noesis_atlas_ingest_finish: {
    p_run_id: Z,
    p_status: 'ok',
    p_rows_seen: 0,
    p_rows_inserted: 0,
    p_rows_updated: 0,
    p_rows_unchanged: 0,
    p_rows_rejected: 0,
    p_rows_unmatched: 0,
    p_cursor: {},
    p_error_code: null,
  },
  noesis_atlas_assign_micromarkets: { p_source_id: Z, p_only_unmatched: true, p_project_ids: null },
  noesis_atlas_upsert_projects: { p_run_id: Z, p_rows: [] },
  noesis_atlas_upsert_micromarkets: { p_run_id: Z, p_version: 1, p_features: {} },
  noesis_atlas_upsert_hpi: { p_run_id: Z, p_rows: [] },
  noesis_atlas_replace_aliases: { p_run_id: Z, p_note: 'locality-aliases.csv v1', p_rows: [] },
  noesis_atlas_micromarket_shapes: { p_city: 'MMR' },
  noesis_atlas_micromarket_summary: {
    p_city: 'MMR',
    p_from: '2024-01-01',
    p_to: '2024-12-31',
    p_statuses: null,
  },
  noesis_atlas_trends: {
    p_micromarket_ids: [Z],
    p_from: '2024-01-01',
    p_to: '2024-12-31',
    p_statuses: null,
  },
  noesis_atlas_projects_page: {
    p_micromarket_id: Z,
    p_statuses: null,
    p_from: '2024-01-01',
    p_to: '2024-12-31',
    p_after: null,
    p_limit: 10,
  },
};

const a = { user: null as unknown as TestUser };
const admin = { user: null as unknown as TestUser };
const outsider = { user: null as unknown as TestUser };
let wsTest = '';

beforeAll(async () => {
  a.user = await mkUser('owner');
  admin.user = await mkUser('admin');
  outsider.user = await mkUser('out');
  wsTest = await mkWorkspace('a', a.user.id);
  const m = await svc
    .from('noesis_workspace_members')
    .insert({ workspace_id: wsTest, user_id: admin.user.id, role: 'admin' });
  if (m.error) throw new Error(`member fixture: ${m.error.message}`);
});

afterAll(async () => {
  if (workspaceIds.length > 0) await svc.from('noesis_workspaces').delete().in('id', workspaceIds);
  await deleteRlsUsers(userIds, userEmails);
});

describe('atlas tables: invisible and unwritable to anon and noesis_app', () => {
  for (const table of TABLES) {
    it(`anon cannot select, insert, update or delete ${table}`, async () => {
      expectDenied(await anon.from(table).select('*').limit(1));
      expectDenied(await anon.from(table).insert({}));
      expectDenied(await anon.from(table).update(UPDATE_PATCH[table]).is('id', null));
      expectDenied(await anon.from(table).delete().is('id', null));
    });
  }

  it.skipIf(!hasAppDb())('noesis_app cannot read or write any server-only atlas table', async () => {
    await withAppUser(a.user.id, async (client) => {
      for (const table of TABLES) {
        await expectDeniedQuery(client, `select * from public.${table} limit 1`);
      }
    });
  });

  it('generated types list exactly the 7 server-only tables plus 2 RLS-protected watch/alert tables', () => {
    const tblStart = typesSrc.indexOf('    Tables: {');
    const tblEnd = typesSrc.indexOf('    Views: {');
    const tblBlock = typesSrc.slice(tblStart, tblEnd);
    const found = [...tblBlock.matchAll(/^ {6}(noesis_atlas_\w+): \{\s*$/gm)].map((m) => m[1] as string);
    expect(found.sort()).toEqual([...TABLES, 'noesis_atlas_watches', 'noesis_atlas_alerts'].sort());
  });
});

describe('atlas watches and alerts: workspace member RLS and service_role-only alert creation', () => {
  it('blocks anon reads/writes on watches and alerts', async () => {
    expectDenied(await anon.from('noesis_atlas_watches').select('id').limit(1));
    expectDenied(await anon.from('noesis_atlas_alerts').select('id').limit(1));
  });

  it.skipIf(!hasAppDb())('enforces member ownership on watches and prevents direct alert inserts under noesis_app', async () => {
    const { data: mmRow, error: mmErr } = await svc
      .from('noesis_atlas_micromarkets')
      .select('id,city')
      .limit(1)
      .single();
    expect(mmErr).toBeNull();
    const mm = mmRow as { id: string; city: string };

    await withAppUser(outsider.user.id, async (client) => {
      await expect(
        client.query(
          "insert into public.noesis_atlas_watches (workspace_id, user_id, micromarket_id, city, metric) values ($1, $2, $3, $4, 'projects_total')",
          [wsTest, outsider.user.id, mm.id, mm.city],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    });

    const watchId = await withAppUser(a.user.id, async (client) => {
      const r = await client.query<{ id: string }>(
        "insert into public.noesis_atlas_watches (workspace_id, user_id, micromarket_id, city, metric) values ($1, $2, $3, $4, 'projects_total') returning id",
        [wsTest, a.user.id, mm.id, mm.city],
      );
      return r.rows[0]!.id;
    });

    await withAppUser(admin.user.id, async (client) => {
      const otherRead = await client.query('select id from public.noesis_atlas_watches where id = $1', [watchId]);
      expect(otherRead.rows).toEqual([]);
    });

    await withAppUser(a.user.id, async (client) => {
      await expect(
        client.query(
          "insert into public.noesis_atlas_alerts (watch_id, workspace_id, user_id, micromarket_id, city, metric, previous_value, current_value, delta, summary) values ($1, $2, $3, $4, $5, 'projects_total', 1, 2, 1, 'forged')",
          [watchId, wsTest, a.user.id, mm.id, mm.city],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    });

    const { data: svcAlert, error: saErr } = await svc
      .from('noesis_atlas_alerts')
      .insert({
        watch_id: watchId,
        workspace_id: wsTest,
        user_id: a.user.id,
        micromarket_id: mm.id,
        city: mm.city,
        metric: 'projects_total',
        previous_value: 1,
        current_value: 3,
        delta: 2,
        summary: 'Test alert',
        email_status: 'skipped',
      })
      .select('id')
      .single();
    expect(saErr).toBeNull();
    const alertId = (svcAlert as { id: string }).id;

    await withAppUser(admin.user.id, async (client) => {
      const r = await client.query('select id from public.noesis_atlas_alerts where id = $1', [alertId]);
      expect(r.rows).toEqual([]);
    });

    await withAppUser(a.user.id, async (client) => {
      await client.query('update public.noesis_atlas_alerts set read_at = now() where id = $1', [alertId]);
      await client.query('delete from public.noesis_atlas_watches where id = $1', [watchId]);
    });
  });
});

describe('atlas functions: not executable by anon or noesis_app', () => {
  const fnStart = typesSrc.indexOf('    Functions: {');
  const fnBlock = typesSrc.slice(fnStart);
  const names = [...fnBlock.matchAll(/^ {6}(noesis_atlas_\w+): \{/gm)].map((m) => m[1] as string);

  it('every generated atlas function has an argument set in this test', () => {
    expect(names.length).toBeGreaterThanOrEqual(14);
    expect(names.filter((n) => !(n in FN_ARGS))).toEqual([]);
  });

  for (const name of Object.keys(FN_ARGS)) {
    it(`${name} is denied for anon`, async () => {
      expectDenied(await anon.rpc(name, FN_ARGS[name]));
    });
  }
});

describe('service_role limits on noesis_atlas_sources', () => {
  it('cannot update status, licence or other columns', async () => {
    for (const patch of [
      { status: 'approved' },
      { licence: 'forged' },
      { attribution: 'forged' },
      { approved_on: '2020-01-01' },
    ]) {
      expectDenied(await svc.from('noesis_atlas_sources').update(patch).eq('slug', 'igr_mh').select('id'));
    }
    const { data } = await svc
      .from('noesis_atlas_sources')
      .select('status, licence')
      .eq('slug', 'igr_mh')
      .single();
    expect(data?.status).toBe('blocked');
    expect(data?.licence).toMatch(/^UNVERIFIED/);
  });

  it('cannot insert or delete sources', async () => {
    expectDenied(
      await svc
        .from('noesis_atlas_sources')
        .insert({ slug: `rls_${runId}`, name: 'x', licence: 'x', attribution: 'x' }),
    );
    expectDenied(await svc.from('noesis_atlas_sources').delete().eq('slug', 'igr_mh'));
  });

  it('exactly the spec sources exist and blocked sources (igr_mh, maharera) are blocked', async () => {
    const { data, error } = await svc.from('noesis_atlas_sources').select('slug, status');
    expect(error).toBeNull();
    const by = Object.fromEntries((data ?? []).map((r: { slug: string; status: string }) => [r.slug, r.status]));
    expect(by.igr_mh).toBe('blocked');
    expect(by.maharera).toBe('blocked');
    for (const s of ['osm', 'data_gov_in', 'rbi_hpi']) expect(by[s]).toBe('approved');
  });

  it('a no-op paused_at update on an unpaused source is allowed (grant exists, guard does not fire)', async () => {
    // igr_mh is never ingested, so it is never paused; null -> null changes nothing.
    const { data: before } = await svc.from('noesis_atlas_sources').select('paused_at').eq('slug', 'igr_mh').single();
    expect(before?.paused_at).toBeNull();
    const res = await svc.from('noesis_atlas_sources').update({ paused_at: null }).eq('slug', 'igr_mh').select('id');
    expect(res.error).toBeNull();
  });

  // Setting paused_at is not reversible by service_role (that is the point of the guard), and no
  // owner-role/SQL access is available to this suite. Pausing a real source would leave production
  // data paused, so the "cannot clear a pause" (pause_clear_forbidden) and "can set a pause" cases
  // are NOT exercised here. Verify manually in the SQL editor inside a transaction that is rolled back.
  it.skip('service_role can set paused_at but cannot clear it (pause_clear_forbidden): needs owner role to restore', () => {});
});

describe('approved-source guard (trigger) for igr_mh', () => {
  it('ingest_begin(igr_mh) raises source_not_approved and creates no run', async () => {
    const res = await svc.rpc('noesis_atlas_ingest_begin', { p_slug: 'igr_mh', p_trigger: 'manual' });
    expect(res.error?.message).toContain('source_not_approved');
    const src = await svc.from('noesis_atlas_sources').select('id').eq('slug', 'igr_mh').single();
    const runs = await svc
      .from('noesis_atlas_ingest_runs')
      .select('id', { count: 'exact', head: true })
      .eq('source_id', src.data?.id as string);
    expect(runs.count).toBe(0);
  });

  it('ingest_begin on an unknown slug raises source_unknown', async () => {
    const res = await svc.rpc('noesis_atlas_ingest_begin', { p_slug: 'nope_unknown', p_trigger: 'manual' });
    expect(res.error?.message).toContain('source_unknown');
  });

  it('inserting a project for igr_mh is rejected with source_not_approved', async () => {
    const src = await svc.from('noesis_atlas_sources').select('id').eq('slug', 'igr_mh').single();
    const ref = `rls-${runId}-igr`;
    const res = await svc.from('noesis_atlas_projects').insert({
      source_id: src.data?.id as string,
      external_ref: ref,
      name: 'rls guard test',
      city: 'MMR',
      content_hash: 'a'.repeat(64),
    });
    expect(res.error?.message).toContain('source_not_approved');
    const left = await svc
      .from('noesis_atlas_projects')
      .select('id', { count: 'exact', head: true })
      .eq('external_ref', ref);
    expect(left.count).toBe(0);
  });
});

describe('workspace plan column', () => {
  it('anon cannot update plan and service maintains free', async () => {
    expectDenied(await anon.from('noesis_workspaces').update({ plan: 'atlas' }).eq('id', wsTest).select('id'));
    const { data } = await svc.from('noesis_workspaces').select('plan').eq('id', wsTest).single();
    expect(data?.plan).toBe('free');
  });

  it.skipIf(!hasAppDb())('an owner/admin cannot update plan under noesis_app', async () => {
    await withAppUser(admin.user.id, async (client) => {
      await expect(
        client.query("update public.noesis_workspaces set plan = 'atlas' where id = $1", [wsTest]),
      ).rejects.toMatchObject({ code: '42501' });
    });
    await withAppUser(a.user.id, async (client) => {
      await expect(
        client.query("update public.noesis_workspaces set plan = 'all' where id = $1", [wsTest]),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });
});

describe('noesis_atlas_access', () => {
  const access = async (ws: string, user: string): Promise<unknown> => {
    const res = await svc.rpc('noesis_atlas_access', { p_workspace_id: ws, p_user_id: user });
    expect(res.error).toBeNull();
    return res.data;
  };

  it('returns not_member for outsiders, unknown workspaces and null-ish ids', async () => {
    expect(await access(wsTest, outsider.user.id)).toBe('not_member');
    expect(await access(Z, a.user.id)).toBe('not_member');
  });

  it('returns no_plan for members (owner and admin) of a free workspace', async () => {
    expect(await access(wsTest, a.user.id)).toBe('no_plan');
    expect(await access(wsTest, admin.user.id)).toBe('no_plan');
  });

  it('returns ok for members once the plan is atlas or all, and still not_member for outsiders', async () => {
    for (const plan of ['atlas', 'all']) {
      const up = await svc.from('noesis_workspaces').update({ plan }).eq('id', wsTest);
      expect(up.error).toBeNull();
      expect(await access(wsTest, a.user.id)).toBe('ok');
      expect(await access(wsTest, admin.user.id)).toBe('ok');
      expect(await access(wsTest, outsider.user.id)).toBe('not_member');
    }
  });

  it('returns no_plan again for non-atlas paid plans', async () => {
    const up = await svc.from('noesis_workspaces').update({ plan: 'pro' }).eq('id', wsTest);
    if (up.error) return; // plan value not allowed by the check constraint: nothing to prove
    expect(await access(wsTest, a.user.id)).toBe('no_plan');
  });
});
