import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, hasAppDb, mkRlsUser, svc, withAppUser, type Res, type TestUser } from './helpers';

const runId = randomUUID().slice(0, 8);
const userIds: string[] = [];
const userEmails: string[] = [];
const workspaceIds: string[] = [];

async function mkWorkspace(tag: string, owner: string): Promise<string> {
  const res = await svc.rpc('noesis_create_workspace', {
    p_name: `RLS ${runId} rep ${tag}`,
    p_slug: `rls-${runId}-rep-${tag}`,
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

describe('Phase 6.2 scheduled report schedules & deliveries RLS', () => {
  let ownerUser: TestUser;
  let strangerUser: TestUser;
  let wsA: string;
  let wsB: string;
  const dashA = randomUUID();
  const dashB = randomUUID();
  const schedId = randomUUID();

  beforeAll(async () => {
    ownerUser = await mkRlsUser(runId, 'rep-owner');
    strangerUser = await mkRlsUser(runId, 'rep-stranger');
    userIds.push(ownerUser.id, strangerUser.id);
    userEmails.push(ownerUser.email, strangerUser.email);
    wsA = await mkWorkspace('a', ownerUser.id);
    wsB = await mkWorkspace('b', strangerUser.id);

    await svc.from('noesis_dashboards').insert([
      { id: dashA, workspace_id: wsA, name: 'Dash A', slug: `dash-a-${runId}`, created_by: ownerUser.id },
      { id: dashB, workspace_id: wsB, name: 'Dash B', slug: `dash-b-${runId}`, created_by: strangerUser.id },
    ]);

    const { error: sErr } = await svc.from('noesis_report_schedules').insert({
      id: schedId,
      workspace_id: wsA,
      dashboard_id: dashA,
      name: 'Digest A',
      cadence: 'daily',
      hour_utc: 8,
      tenant_value: 'acme',
      recipients: ['ops@acme.test'],
      next_run_at: new Date().toISOString(),
      created_by: ownerUser.id,
    });
    if (sErr) throw new Error(`seed schedule failed: ${sErr.message}`);

    await svc.from('noesis_report_deliveries').insert({
      schedule_id: schedId,
      workspace_id: wsA,
      status: 'sent',
      recipient_count: 1,
      pdf_bytes: 512,
    });
  });

  afterAll(async () => {
    for (const id of workspaceIds) {
      await svc.from('noesis_workspaces').delete().eq('id', id);
    }
    await deleteRlsUsers(userIds, userEmails);
  });

  it('denies anon reads and writes on report schedules & deliveries', async () => {
    expectDenied(await anon.from('noesis_report_schedules').select('id').eq('workspace_id', wsA));
    expectDenied(await anon.from('noesis_report_deliveries').select('status').eq('workspace_id', wsA));
    expectDenied(
      await anon.from('noesis_report_schedules').insert({
        workspace_id: wsA,
        dashboard_id: dashA,
        name: 'Bypass',
        cadence: 'daily',
        hour_utc: 8,
        tenant_value: 'acme',
        recipients: ['a@b.com'],
        next_run_at: new Date().toISOString(),
      }),
    );
  });

  it.skipIf(!hasAppDb())('allows member reads while denying non-members and client writes under noesis_app', async () => {
    await withAppUser(ownerUser.id, async (client) => {
      const s = await client.query('select id, name from public.noesis_report_schedules where workspace_id = $1', [
        wsA,
      ]);
      expect(s.rows).toHaveLength(1);
      const d = await client.query('select status from public.noesis_report_deliveries where workspace_id = $1', [wsA]);
      expect(d.rows).toHaveLength(1);
      await expect(
        client.query(
          "insert into public.noesis_report_schedules (workspace_id, dashboard_id, name, cadence, hour_utc, tenant_value, recipients, next_run_at) values ($1, $2, 'Bypass', 'daily', 8, 'acme', array['a@b.com'], now())",
          [wsA, dashA],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    });

    await withAppUser(strangerUser.id, async (client) => {
      const s = await client.query('select id from public.noesis_report_schedules where workspace_id = $1', [wsA]);
      expect(s.rows).toHaveLength(0);
    });
  });

  it('rejects schedules pointing at a dashboard from another workspace (trigger)', async () => {
    const cross = await svc.from('noesis_report_schedules').insert({
      workspace_id: wsA,
      dashboard_id: dashB,
      name: 'Cross tenant',
      cadence: 'daily',
      hour_utc: 8,
      tenant_value: 'acme',
      recipients: ['a@b.com'],
      next_run_at: new Date().toISOString(),
    });
    expect(cross.error).not.toBeNull();
    expect(cross.error?.code).toBe('42501');
  });
});
