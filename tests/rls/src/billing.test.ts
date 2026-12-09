import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { anon, deleteRlsUsers, expectDeniedQuery, hasAppDb, mkRlsUser, svc, withAppUser, type Res, type TestUser } from './helpers';

const runId = randomUUID().slice(0, 8);
const userIds: string[] = [];
const userEmails: string[] = [];
const workspaceIds: string[] = [];
const proofPaths: string[] = [];

async function mkWorkspace(tag: string, owner: string): Promise<string> {
  const res = await svc.rpc('noesis_create_workspace', {
    p_name: `RLS ${runId} bill ${tag}`,
    p_slug: `rls-${runId}-bill-${tag}`,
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

describe('Phase 5.2 billing & UPI RLS, atomic approval, and usage RPCs', () => {
  let ownerUser: TestUser;
  let adminUser: TestUser;
  let strangerUser: TestUser;
  let wsId: string;
  const now = new Date();
  const monthStartIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)).toISOString();

  beforeAll(async () => {
    ownerUser = await mkRlsUser(runId, 'bill-owner');
    adminUser = await mkRlsUser(runId, 'bill-admin', { isPlatformAdmin: true });
    strangerUser = await mkRlsUser(runId, 'bill-stranger');
    userIds.push(ownerUser.id, adminUser.id, strangerUser.id);
    userEmails.push(ownerUser.email, adminUser.email, strangerUser.email);
    wsId = await mkWorkspace('main', ownerUser.id);

    const { error: ueErr } = await svc.from('noesis_usage_events').insert([
      {
        workspace_id: wsId,
        event_type: 'embed.viewer_seen',
        quantity: 1,
        metadata: { viewerHash: `vh_${runId}_1` },
      },
      {
        workspace_id: wsId,
        event_type: 'embed.viewer_seen',
        quantity: 1,
        metadata: { viewerHash: `vh_${runId}_1` },
      },
      {
        workspace_id: wsId,
        event_type: 'embed.viewer_seen',
        quantity: 1,
        metadata: { viewerHash: `vh_${runId}_2` },
      },
    ]);
    if (ueErr) throw new Error(`seed usage failed: ${ueErr.message}`);
  });

  afterAll(async () => {
    if (proofPaths.length > 0) {
      await svc.storage.from('noesis-payment-proofs').remove(proofPaths);
    }
    for (const id of workspaceIds) {
      await svc.from('noesis_workspaces').delete().eq('id', id);
    }
    await deleteRlsUsers(userIds, userEmails);
  });

  it('denies anon on all billing tables, proofs bucket, and RPCs', async () => {
    for (const table of [
      'noesis_subscriptions',
      'noesis_billing_events',
      'noesis_manual_payments',
      'noesis_payment_requests',
      'noesis_admin_actions',
    ] as const) {
      expectDenied(await anon.from(table).select('*').limit(1));
    }

    expectDenied(
      await anon.rpc('noesis_usage_month_summary', {
        p_workspace_id: wsId,
        p_month_start: monthStartIso,
      }),
    );
    expectDenied(
      await anon.rpc('noesis_has_month_viewer', {
        p_workspace_id: wsId,
        p_month_start: monthStartIso,
        p_viewer_hash: `vh_${runId}_1`,
      }),
    );
    expectDenied(
      await anon.rpc('noesis_decide_payment_request', {
        p_request_id: randomUUID(),
        p_admin_user_id: adminUser.id,
        p_decision: 'approve',
        p_reason: null,
        p_action_id: null,
      }),
    );

    const listProofs = await anon.storage.from('noesis-payment-proofs').list('');
    expect(listProofs.error ?? listProofs.data).toBeTruthy();
    if (!listProofs.error) expect(listProofs.data).toEqual([]);
  });

  it('computes month usage summary and MAV membership via service RPCs', async () => {
    const sum = await svc.rpc('noesis_usage_month_summary', {
      p_workspace_id: wsId,
      p_month_start: monthStartIso,
    });
    expect(sum.error).toBeNull();
    const row = Array.isArray(sum.data) ? sum.data[0] : sum.data;
    expect(Number(row?.mav_count)).toBe(2);

    const seen = await svc.rpc('noesis_has_month_viewer', {
      p_workspace_id: wsId,
      p_month_start: monthStartIso,
      p_viewer_hash: `vh_${runId}_1`,
    });
    expect(seen.error).toBeNull();
    expect(seen.data).toBe(true);
  });

  it('enforces single-use atomic approval and active subscription extension in noesis_decide_payment_request', async () => {
    const reqId = randomUUID();
    const approveActId = randomUUID();
    const rejectActId = randomUUID();
    const utr = String(Date.now()).slice(-12);

    const insReq = await svc.from('noesis_payment_requests').insert({
      id: reqId,
      reference: `PAY-RLS-${runId}`,
      workspace_id: wsId,
      user_id: ownerUser.id,
      product_slug: 'embed',
      plan: 'starter',
      period_months: 1,
      amount_inr: 2499,
      status: 'submitted',
      utr,
      submitted_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(insReq.error).toBeNull();

    // Duplicate UTR blocked by partial unique index
    const dupUtr = await svc.from('noesis_payment_requests').insert({
      id: randomUUID(),
      reference: `PAY-RLS-${runId}-DUP`,
      workspace_id: wsId,
      user_id: ownerUser.id,
      product_slug: 'embed',
      plan: 'starter',
      period_months: 1,
      amount_inr: 2499,
      status: 'submitted',
      utr,
      submitted_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(dupUtr.error?.code).toBe('23505');

    const insActs = await svc.from('noesis_admin_actions').insert([
      {
        id: approveActId,
        payment_request_id: reqId,
        action: 'approve',
        token_hash: `a_${runId}`.padEnd(64, '0'),
        expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      },
      {
        id: rejectActId,
        payment_request_id: reqId,
        action: 'reject',
        token_hash: `r_${runId}`.padEnd(64, '0'),
        expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      },
    ]);
    expect(insActs.error).toBeNull();

    const approved = await svc.rpc('noesis_decide_payment_request', {
      p_request_id: reqId,
      p_admin_user_id: adminUser.id,
      p_decision: 'approve',
      p_reason: 'Matched UTR in bank statement',
      p_action_id: approveActId,
    });
    expect(approved.error).toBeNull();
    expect(approved.data).toMatchObject([{ applied: true, outcome: 'approved', workspace_id: wsId }]);

    const { data: wsRow } = await svc.from('noesis_workspaces').select('plan').eq('id', wsId).single();
    expect(wsRow?.plan).toBe('starter');

    const { data: subRow } = await svc
      .from('noesis_subscriptions')
      .select('product_slug, plan, status, source')
      .eq('workspace_id', wsId)
      .eq('product_slug', 'embed')
      .single();
    expect(subRow).toMatchObject({ product_slug: 'embed', plan: 'starter', status: 'active', source: 'upi_manual' });

    // Replay of sibling reject token must not mutate request
    const replayReject = await svc.rpc('noesis_decide_payment_request', {
      p_request_id: reqId,
      p_admin_user_id: adminUser.id,
      p_decision: 'reject',
      p_reason: 'replay',
      p_action_id: rejectActId,
    });
    expect(replayReject.error).toBeNull();
    expect(replayReject.data?.[0]?.applied).toBe(false);
  });

  it.skipIf(!hasAppDb())('enforces member reads and blocks outsider/mutations under noesis_app', async () => {
    await withAppUser(ownerUser.id, async (client) => {
      const reqs = await client.query('select id from public.noesis_payment_requests where workspace_id = $1', [wsId]);
      expect(reqs.rows.length).toBeGreaterThanOrEqual(1);
      const subs = await client.query('select id from public.noesis_subscriptions where workspace_id = $1', [wsId]);
      expect(subs.rows.length).toBeGreaterThanOrEqual(1);
      await expectDeniedQuery(client, 'select * from public.noesis_admin_actions');
      await expectDeniedQuery(client, 'select * from public.noesis_billing_events');
    });

    await withAppUser(strangerUser.id, async (client) => {
      const reqs = await client.query('select id from public.noesis_payment_requests where workspace_id = $1', [wsId]);
      expect(reqs.rows).toHaveLength(0);
      const subs = await client.query('select id from public.noesis_subscriptions where workspace_id = $1', [wsId]);
      expect(subs.rows).toHaveLength(0);
    });
  });
});
