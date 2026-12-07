import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadTestEnv } from './env';
import { USER_ID_FILE } from './user-ids';

const env = loadTestEnv();
const runId = randomUUID().slice(0, 8);
const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } } as const;
const svc: SupabaseClient = createClient(env.url, env.secretKey, NO_SESSION);
const anon: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);

type Err = { code?: string; message: string } | null;
type Res = { data: unknown; error: Err };
type TestUser = { id: string; email: string };

const userIds: string[] = [];
const workspaceIds: string[] = [];

async function mkUser(tag: string): Promise<TestUser> {
  const email = `noesis-rls+${runId}-rep-${tag}@example.com`;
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
  if (error || !data.properties?.hashed_token) throw new Error(`generateLink: ${error?.message}`);
  const client: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);
  const res = await client.auth.verifyOtp({
    token_hash: data.properties.hashed_token,
    type: 'magiclink',
  });
  if (res.error || !res.data.session) throw new Error(`verifyOtp: ${res.error?.message}`);
  return client;
}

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
  let ownerClient: SupabaseClient;
  let strangerClient: SupabaseClient;
  let wsA: string;
  let wsB: string;
  const dashA = randomUUID();
  const dashB = randomUUID();
  const schedId = randomUUID();

  beforeAll(async () => {
    ownerUser = await mkUser('owner');
    strangerUser = await mkUser('stranger');
    ownerClient = await sessionFor(ownerUser);
    strangerClient = await sessionFor(strangerUser);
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
    for (const uid of userIds) {
      await svc.auth.admin.deleteUser(uid);
    }
  });

  it('allows member reads while denying non-members, anon, and client mutations', async () => {
    const ownerRead = await ownerClient.from('noesis_report_schedules').select('id, name').eq('workspace_id', wsA);
    expect(ownerRead.error).toBeNull();
    expect(ownerRead.data).toHaveLength(1);

    const delivRead = await ownerClient.from('noesis_report_deliveries').select('status').eq('workspace_id', wsA);
    expect(delivRead.error).toBeNull();
    expect(delivRead.data).toHaveLength(1);

    const strangerRead = await strangerClient.from('noesis_report_schedules').select('id').eq('workspace_id', wsA);
    expect(strangerRead.error).toBeNull();
    expect(strangerRead.data).toEqual([]);

    expectDenied(await anon.from('noesis_report_schedules').select('id').eq('workspace_id', wsA));
    expectDenied(
      await ownerClient.from('noesis_report_schedules').insert({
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

