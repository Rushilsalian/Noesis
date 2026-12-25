import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, expectDeniedQuery, hasAppDb, mkRlsUser, svc, withAppUser, type Res, type TestUser } from './helpers';

// Lineage hosted scans (spec docs/specs/lineage-platform.md section 7 and 11 "RLS"). Needs migration
// 20261211000200_noesis_lineage_scans.sql applied to the dev project.

const runId = randomUUID().slice(0, 8);
const userIds: string[] = [];
const userEmails: string[] = [];
const workspaceIds: string[] = [];

async function mkUser(tag: string): Promise<TestUser> {
  const u = await mkRlsUser(runId, `scan-${tag}`);
  userIds.push(u.id);
  userEmails.push(u.email);
  return u;
}

async function mkWorkspace(tag: string, owner: string): Promise<string> {
  const res = await svc.rpc('noesis_create_workspace', {
    p_name: `RLS ${runId} scan ${tag}`,
    p_slug: `rls-${runId}-scan-${tag}`,
    p_owner: owner,
  });
  if (res.error || !res.data) throw new Error(`workspace ${tag}: ${res.error?.message}`);
  const id = (res.data as { id: string }).id;
  workspaceIds.push(id);
  return id;
}

async function addMember(ws: string, user: string, role: 'viewer' | 'editor'): Promise<void> {
  const { error } = await svc.from('noesis_workspace_members').insert({ workspace_id: ws, user_id: user, role });
  if (error) throw new Error(`member ${role}: ${error.message}`);
}

async function mkDatasource(ws: string, tag: string): Promise<string> {
  const { data, error } = await svc
    .from('noesis_datasources')
    .insert({ workspace_id: ws, name: `ds-scan-${tag}`, type: 'postgres', secret_ciphertext: 'v1.dummy-ciphertext' })
    .select('id')
    .single();
  if (error || !data) throw new Error(`datasource ${tag}: ${error?.message}`);
  return data.id as string;
}

type ScanOpts = {
  ws: string;
  by: string | null;
  origin?: 'hosted' | 'upload';
  status?: 'queued' | 'reading' | 'parsing' | 'ready' | 'failed';
  errorCode?: string | null;
  datasourceId?: string | null;
  consent?: number | null;
};

function scanRow(o: ScanOpts): Record<string, unknown> {
  const id = randomUUID();
  const origin = o.origin ?? 'hosted';
  return {
    id,
    workspace_id: o.ws,
    created_by: o.by,
    datasource_id: o.datasourceId ?? null,
    origin,
    label: `scan-${runId}`,
    status: o.status ?? 'ready',
    error_code: o.errorCode ?? null,
    storage_path: `scans/${o.ws}/${id}.json`,
    consent_version: o.consent === undefined ? (origin === 'hosted' ? 1 : null) : o.consent,
    expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  };
}

async function svcScan(o: ScanOpts): Promise<string> {
  const row = scanRow(o);
  const { error } = await svc.from('noesis_lineage_scans').insert(row);
  if (error) throw new Error(`scan seed: ${error.message}`);
  return row.id as string;
}

const INSERT_SQL = `insert into public.noesis_lineage_scans
  (id, workspace_id, created_by, datasource_id, origin, label, status, storage_path, consent_version, expires_at)
  values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`;

function insertParams(o: ScanOpts): unknown[] {
  const r = scanRow(o);
  return [r.id, r.workspace_id, r.created_by, r.datasource_id, r.origin, r.label, r.status, r.storage_path, r.consent_version, r.expires_at];
}

const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();

let owner: TestUser;
let editor: TestUser;
let viewer: TestUser;
let stranger: TestUser;
let wsA: string;
let wsB: string;
let wsFree2: string;
let dsA: string;
let dsB: string;
let seededScan: string;

beforeAll(async () => {
  owner = await mkUser('owner');
  editor = await mkUser('editor');
  viewer = await mkUser('viewer');
  stranger = await mkUser('stranger');
  wsA = await mkWorkspace('a', owner.id);
  wsB = await mkWorkspace('b', owner.id);
  wsFree2 = await mkWorkspace('c', owner.id);
  await addMember(wsA, editor.id, 'editor');
  await addMember(wsA, viewer.id, 'viewer');
  dsA = await mkDatasource(wsA, 'a');
  dsB = await mkDatasource(wsB, 'b');
  seededScan = await svcScan({ ws: wsA, by: owner.id, status: 'ready' });
});

afterAll(async () => {
  if (workspaceIds.length > 0) {
    await svc.from('noesis_lineage_scans').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_lineage_reports').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_subscriptions').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_datasources').delete().in('workspace_id', workspaceIds);
    await svc.from('noesis_workspaces').delete().in('id', workspaceIds);
  }
  await deleteRlsUsers(userIds, userEmails);
});

function denied(res: Res, what: string): void {
  expect(res.error, `${what}: expected an error`).not.toBeNull();
  expect(res.error?.code, `${what}: ${res.error?.message}`).toBe('42501');
}

describe('noesis_lineage_scans grants and roles', () => {
  it('anon and authenticated-role clients have no access', async () => {
    denied(await anon.from('noesis_lineage_scans').select('id').limit(1), 'anon select');
    denied(await anon.from('noesis_lineage_scans').insert(scanRow({ ws: wsA, by: owner.id })), 'anon insert');
    denied(await anon.rpc('noesis_lineage_fail_stale_scans', { p_minutes: 15 }), 'anon fail_stale');
    denied(await anon.rpc('noesis_lineage_user_free_hosted_scans', { p_month_start: monthStart }), 'anon user count');
    denied(await anon.rpc('noesis_lineage_usage', { p_workspace_id: wsA, p_month_start: monthStart }), 'anon usage');
  });

  it.skipIf(!hasAppDb())('noesis_app cannot call the cron function', async () => {
    await withAppUser(owner.id, async (client) => {
      await expectDeniedQuery(client, 'select public.noesis_lineage_fail_stale_scans(15)');
    });
  });

  it('service role can run the cron function', async () => {
    const res = await svc.rpc('noesis_lineage_fail_stale_scans', { p_minutes: 15 });
    expect(res.error).toBeNull();
    // Returns a table of the failed scans' old catalog paths (nulls possible), not a count.
    expect(Array.isArray(res.data)).toBe(true);
    for (const row of res.data as { catalog_path: string | null }[]) {
      expect(Object.keys(row)).toEqual(['catalog_path']);
    }
  });
});

describe('noesis_lineage_scans RLS as noesis_app', () => {
  it.skipIf(!hasAppDb())('viewer can select but not write', async () => {
    await withAppUser(viewer.id, async (client) => {
      const sel = await client.query('select id from public.noesis_lineage_scans where id = $1', [seededScan]);
      expect(sel.rows).toHaveLength(1);
      await expectDeniedQuery(client, INSERT_SQL, insertParams({ ws: wsA, by: viewer.id, status: 'ready' }));
      const upd = await client.query("update public.noesis_lineage_scans set label = 'x' where id = $1 returning id", [seededScan]);
      expect(upd.rows).toHaveLength(0);
      const del = await client.query('delete from public.noesis_lineage_scans where id = $1 returning id', [seededScan]);
      expect(del.rows).toHaveLength(0);
    });
  });

  it.skipIf(!hasAppDb())('editor can insert (own created_by), update allowed columns and delete', async () => {
    await withAppUser(editor.id, async (client) => {
      const o: ScanOpts = { ws: wsA, by: editor.id, status: 'ready' };
      const p = insertParams(o);
      await client.query(INSERT_SQL, p);
      const upd = await client.query("update public.noesis_lineage_scans set label = 'renamed' where id = $1 returning id", [p[0]]);
      expect(upd.rows).toHaveLength(1);
      // Columns routes never write are not granted.
      await expectDeniedQuery(client, "update public.noesis_lineage_scans set expires_at = now() where id = $1", [p[0]]);
      await expectDeniedQuery(client, "update public.noesis_lineage_scans set origin = 'upload' where id = $1", [p[0]]);
      const del = await client.query('delete from public.noesis_lineage_scans where id = $1 returning id', [p[0]]);
      expect(del.rows).toHaveLength(1);
    });
  });

  it.skipIf(!hasAppDb())('editor insert must set created_by to the current user', async () => {
    await withAppUser(editor.id, async (client) => {
      await expectDeniedQuery(client, INSERT_SQL, insertParams({ ws: wsA, by: owner.id, status: 'ready' }));
      await expectDeniedQuery(client, INSERT_SQL, insertParams({ ws: wsA, by: null, status: 'ready' }));
    });
  });

  it.skipIf(!hasAppDb())('non-member sees 0 rows and cannot write', async () => {
    await withAppUser(stranger.id, async (client) => {
      const sel = await client.query('select id from public.noesis_lineage_scans where workspace_id = $1', [wsA]);
      expect(sel.rows).toHaveLength(0);
      await expectDeniedQuery(client, INSERT_SQL, insertParams({ ws: wsA, by: stranger.id, status: 'ready' }));
      const del = await client.query('delete from public.noesis_lineage_scans where id = $1 returning id', [seededScan]);
      expect(del.rows).toHaveLength(0);
    });
  });

  it.skipIf(!hasAppDb())('unset noesis.user_id sees 0 rows', async () => {
    await withAppUser(null, async (client) => {
      const sel = await client.query('select id from public.noesis_lineage_scans');
      expect(sel.rows).toHaveLength(0);
    });
  });

  it.skipIf(!hasAppDb())('hosted scans require a consent version', async () => {
    await withAppUser(editor.id, async (client) => {
      await expectDeniedQuery(
        client,
        INSERT_SQL,
        insertParams({ ws: wsA, by: editor.id, origin: 'hosted', consent: null, status: 'ready' }),
        '23514',
      );
    });
  });
});

describe('noesis_lineage_scans constraints', () => {
  it('composite FK rejects a datasource from another workspace', async () => {
    const row = scanRow({ ws: wsA, by: owner.id, status: 'ready', datasourceId: dsB });
    const res = await svc.from('noesis_lineage_scans').insert(row);
    expect(res.error?.code).toBe('23503');
    const ok = await svc.from('noesis_lineage_scans').insert(scanRow({ ws: wsA, by: owner.id, status: 'ready', datasourceId: dsA }));
    expect(ok.error).toBeNull();
  });

  it('deleting a datasource nulls datasource_id but keeps the scan and its workspace', async () => {
    const ds = await mkDatasource(wsA, 'del');
    const id = await svcScan({ ws: wsA, by: owner.id, status: 'ready', datasourceId: ds });
    const del = await svc.from('noesis_datasources').delete().eq('id', ds);
    expect(del.error).toBeNull();
    const { data } = await svc.from('noesis_lineage_scans').select('datasource_id, workspace_id').eq('id', id).single();
    expect(data).toMatchObject({ datasource_id: null, workspace_id: wsA });
  });

  it('a second active scan in the same workspace is blocked; finished scans do not block', async () => {
    const first = await svcScan({ ws: wsB, by: owner.id, status: 'queued' });
    const second = await svc.from('noesis_lineage_scans').insert(scanRow({ ws: wsB, by: owner.id, status: 'reading' }));
    expect(second.error?.code).toBe('23505');
    const done = await svc.from('noesis_lineage_scans').update({ status: 'ready' }).eq('id', first);
    expect(done.error).toBeNull();
    const third = await svc.from('noesis_lineage_scans').insert(scanRow({ ws: wsB, by: owner.id, status: 'parsing' }));
    expect(third.error).toBeNull();
    await svc.from('noesis_lineage_scans').update({ status: 'ready' }).eq('workspace_id', wsB);
  });

  it('rejects bad status, storage_path and sha256', async () => {
    const badStatus = await svc.from('noesis_lineage_scans').insert({ ...scanRow({ ws: wsA, by: owner.id }), status: 'expired' });
    expect(badStatus.error?.code).toBe('23514');
    const badPath = await svc.from('noesis_lineage_scans').insert({ ...scanRow({ ws: wsA, by: owner.id }), storage_path: `scans/${wsB}/x.json` });
    expect(badPath.error?.code).toBe('23514');
    const badSha = await svc.from('noesis_lineage_scans').insert({ ...scanRow({ ws: wsA, by: owner.id }), sha256: 'XYZ' });
    expect(badSha.error?.code).toBe('23514');
  });

  it('cron fails stale active scans only, nulls their catalog_path and returns the old paths', async () => {
    const ws = await mkWorkspace('stale', owner.id);
    // updated_at is trigger-managed on UPDATE, but an INSERT may set it: seed one genuinely old active scan.
    const staleRow = scanRow({ ws, by: owner.id, status: 'queued' });
    staleRow.catalog_path = `catalogs/${ws}/${staleRow.id as string}.json`;
    staleRow.updated_at = new Date(Date.now() - 3 * 3_600_000).toISOString();
    const ins = await svc.from('noesis_lineage_scans').insert(staleRow);
    expect(ins.error).toBeNull();

    const res = await svc.rpc('noesis_lineage_fail_stale_scans', { p_minutes: 60 });
    expect(res.error).toBeNull();
    expect((res.data as { catalog_path: string | null }[]).map((r) => r.catalog_path)).toContain(staleRow.catalog_path);
    const { data: failed } = await svc
      .from('noesis_lineage_scans')
      .select('status, error_code, catalog_path')
      .eq('id', staleRow.id as string)
      .single();
    expect(failed).toEqual({ status: 'failed', error_code: 'stale_timeout', catalog_path: null });

    const bad = await svc.rpc('noesis_lineage_fail_stale_scans', { p_minutes: 0 });
    expect(bad.error).not.toBeNull();
  });
});

describe('usage and per-user free-plan counts', () => {
  it.skipIf(!hasAppDb())('parse failures do not count toward the monthly hosted quota; other failures do', async () => {
    const ws = await mkWorkspace('usage', owner.id);
    await svcScan({ ws, by: owner.id, status: 'ready' });
    await svcScan({ ws, by: owner.id, status: 'failed', errorCode: 'parse_failed' });
    await svcScan({ ws, by: owner.id, status: 'failed', errorCode: 'parse_timeout' });
    await svcScan({ ws, by: owner.id, status: 'failed', errorCode: 'catalog_failed' });
    await svcScan({ ws, by: owner.id, status: 'ready', origin: 'upload', consent: null });
    await withAppUser(owner.id, async (client) => {
      const r = await client.query('select * from public.noesis_lineage_usage($1, $2)', [ws, monthStart]);
      expect(r.rows[0].hosted_scans_month).toBe(2);
      expect(r.rows[0].stored_scan_count).toBe(2);
    });
    await withAppUser(stranger.id, async (client) => {
      await expectDeniedQuery(client, 'select * from public.noesis_lineage_usage($1, $2)', [ws, monthStart]);
    });
  });

  it.skipIf(!hasAppDb())('per-user count spans free workspaces only and is keyed on the current user', async () => {
    const wsPaid = await mkWorkspace('paid', owner.id);
    const sub = await svc.from('noesis_subscriptions').insert({
      workspace_id: wsPaid,
      product_slug: 'lineage',
      plan: 'lineage_pro',
      status: 'active',
      source: 'upi_manual',
      provider: 'manual_upi',
      created_by: owner.id,
    });
    expect(sub.error).toBeNull();
    const wsF1 = await mkWorkspace('f1', editor.id);
    await svcScan({ ws: wsF1, by: editor.id, status: 'ready' });
    await svcScan({ ws: wsF1, by: editor.id, status: 'failed', errorCode: 'parse_failed' });
    await svcScan({ ws: wsF1, by: editor.id, status: 'failed', errorCode: 'catalog_failed' });
    await svcScan({ ws: wsFree2, by: editor.id, status: 'ready' });
    await svcScan({ ws: wsPaid, by: editor.id, status: 'ready' });
    await svcScan({ ws: wsFree2, by: owner.id, status: 'ready', origin: 'hosted' });
    await withAppUser(editor.id, async (client) => {
      const r = await client.query('select public.noesis_lineage_user_free_hosted_scans($1) as n', [monthStart]);
      expect(r.rows[0].n).toBe(3);
    });
    await withAppUser(null, async (client) => {
      const r = await client.query('select public.noesis_lineage_user_free_hosted_scans($1) as n', [monthStart]);
      expect(r.rows[0].n).toBe(0);
    });
    await svc.from('noesis_lineage_scans').update({ status: 'ready' }).in('workspace_id', [wsF1, wsPaid, wsFree2]);
  });
});

describe('workspace lineage reports and subscriptions', () => {
  it.skipIf(!hasAppDb())('workspace reports are visible to members only; members read the lineage subscription and cannot write it', async () => {
    const id = randomUUID();
    const ins = await svc.from('noesis_lineage_reports').insert({
      id,
      owner_id: owner.id,
      workspace_id: wsA,
      title: 'ws-private',
      storage_path: `reports/${owner.id}/${id}.json`,
      visibility: 'private',
      share_slug: `RLS${runId}wsrep`.padEnd(22, 'x'),
    });
    expect(ins.error).toBeNull();
    const sub = await svc.from('noesis_subscriptions').insert({
      workspace_id: wsA,
      product_slug: 'lineage',
      plan: 'lineage_pro',
      status: 'active',
      source: 'upi_manual',
      provider: 'manual_upi',
      created_by: owner.id,
    });
    expect(sub.error).toBeNull();

    await withAppUser(viewer.id, async (client) => {
      const r = await client.query('select id from public.noesis_lineage_reports where id = $1', [id]);
      expect(r.rows).toHaveLength(1);
      const s = await client.query("select id from public.noesis_subscriptions where workspace_id = $1 and product_slug = 'lineage'", [wsA]);
      expect(s.rows).toHaveLength(1);
      await expectDeniedQuery(client, "update public.noesis_subscriptions set plan = 'lineage_team' where workspace_id = $1", [wsA]);
      await expectDeniedQuery(client, "insert into public.noesis_subscriptions (workspace_id, product_slug, plan, status) values ($1, 'lineage', 'x', 'active')", [wsA]);
    });
    await withAppUser(stranger.id, async (client) => {
      const r = await client.query('select id from public.noesis_lineage_reports where id = $1', [id]);
      expect(r.rows).toHaveLength(0);
      const s = await client.query("select id from public.noesis_subscriptions where workspace_id = $1", [wsA]);
      expect(s.rows).toHaveLength(0);
    });
  });
});
