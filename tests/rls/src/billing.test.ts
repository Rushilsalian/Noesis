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
const eventIds: string[] = [];

async function mkUser(tag: string): Promise<TestUser> {
  const email = `noesis-rls+${runId}-bill-${tag}@example.com`;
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

describe('Phase 5 billing RLS, webhook idempotency & usage RPCs', () => {
  let ownerUser: TestUser;
  let strangerUser: TestUser;
  let ownerClient: SupabaseClient;
  let strangerClient: SupabaseClient;
  let wsId: string;
  const subId = `sub_rls_${runId}`;
  const evtActivate = `evt_${runId}_act`;
  const evtHalt = `evt_${runId}_halt`;
  const payloadHash = 'a'.repeat(64);
  const now = new Date();
  const monthStartIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)).toISOString();

  beforeAll(async () => {
    ownerUser = await mkUser('owner');
    strangerUser = await mkUser('stranger');
    ownerClient = await sessionFor(ownerUser);
    strangerClient = await sessionFor(strangerUser);
    wsId = await mkWorkspace('main', ownerUser.id);

    const { error: subErr } = await svc.from('noesis_subscriptions').insert({
      workspace_id: wsId,
      provider: 'razorpay',
      razorpay_subscription_id: subId,
      razorpay_plan_id: `plan_starter_${runId}`,
      target_plan: 'starter',
      status: 'created',
      created_by: ownerUser.id,
    });
    if (subErr) throw new Error(`seed sub failed: ${subErr.message}`);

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
    if (eventIds.length > 0) {
      await svc.from('noesis_billing_events').delete().in('event_id', eventIds);
    }
    for (const id of workspaceIds) {
      await svc.from('noesis_workspaces').delete().eq('id', id);
    }
    for (const uid of userIds) {
      await svc.auth.admin.deleteUser(uid);
    }
  });

  it('enforces RLS on noesis_subscriptions and server-only lock on noesis_billing_events', async () => {
    // Members can read their own workspace subscription
    const ownerRead = await ownerClient
      .from('noesis_subscriptions')
      .select('razorpay_subscription_id, target_plan, status')
      .eq('workspace_id', wsId);
    expect(ownerRead.error).toBeNull();
    expect(ownerRead.data).toHaveLength(1);

    // Strangers cannot read or write subscriptions; anon cannot read or write subscriptions
    const strangerRead = await strangerClient
      .from('noesis_subscriptions')
      .select('id')
      .eq('workspace_id', wsId);
    expect(strangerRead.error).toBeNull();
    expect(strangerRead.data).toEqual([]);

    expectDenied(
      await ownerClient.from('noesis_subscriptions').insert({
        workspace_id: wsId,
        provider: 'razorpay',
        razorpay_subscription_id: `forged_${runId}`,
        razorpay_plan_id: 'plan_x',
        target_plan: 'growth',
        status: 'active',
      }),
    );
    expectDenied(await anon.from('noesis_subscriptions').select('id').eq('workspace_id', wsId));

    // Billing event ledger is server-only: anon and authenticated are denied
    expectDenied(await ownerClient.from('noesis_billing_events').select('event_id').limit(1));
    expectDenied(await anon.from('noesis_billing_events').select('event_id').limit(1));
  });

  it('denies client RPC execution of billing & usage functions', async () => {
    expectDenied(
      await ownerClient.rpc('noesis_usage_month_summary', {
        p_workspace_id: wsId,
        p_month_start: monthStartIso,
      }),
    );
    expectDenied(
      await ownerClient.rpc('noesis_has_month_viewer', {
        p_workspace_id: wsId,
        p_month_start: monthStartIso,
        p_viewer_hash: `vh_${runId}_1`,
      }),
    );
    expectDenied(
      await ownerClient.rpc('noesis_apply_razorpay_event', {
        p_event_id: `forged_${runId}`,
        p_event_type: 'subscription.activated',
        p_payload_hash: payloadHash,
        p_razorpay_sub_id: subId,
        p_status: 'active',
      }),
    );
  });

  it('applies Razorpay webhook activation idempotently and downgrades on halt', async () => {
    eventIds.push(evtActivate, evtHalt);

    const act1 = await svc.rpc('noesis_apply_razorpay_event', {
      p_event_id: evtActivate,
      p_event_type: 'subscription.activated',
      p_payload_hash: payloadHash,
      p_razorpay_sub_id: subId,
      p_status: 'active',
    });
    expect(act1.error).toBeNull();
    expect(act1.data).toEqual([
      { duplicate: false, applied: true, workspace_id: wsId, new_plan: 'starter' },
    ]);

    const { data: wsUpgraded } = await svc
      .from('noesis_workspaces')
      .select('plan')
      .eq('id', wsId)
      .single();
    expect(wsUpgraded?.plan).toBe('starter');

    // Replay same event_id -> duplicate: true, applied: false
    const actDup = await svc.rpc('noesis_apply_razorpay_event', {
      p_event_id: evtActivate,
      p_event_type: 'subscription.activated',
      p_payload_hash: payloadHash,
      p_razorpay_sub_id: subId,
      p_status: 'active',
    });
    expect(actDup.error).toBeNull();
    expect(actDup.data).toEqual([
      { duplicate: true, applied: false, workspace_id: null, new_plan: null },
    ]);

    // Halt downgrades workspace plan back to free
    const halted = await svc.rpc('noesis_apply_razorpay_event', {
      p_event_id: evtHalt,
      p_event_type: 'subscription.halted',
      p_payload_hash: payloadHash,
      p_razorpay_sub_id: subId,
      p_status: 'halted',
    });
    expect(halted.error).toBeNull();
    expect(halted.data).toEqual([
      { duplicate: false, applied: true, workspace_id: wsId, new_plan: 'free' },
    ]);
  });

  it('computes distinct MAV via noesis_usage_month_summary and noesis_has_month_viewer', async () => {
    const summary = await svc.rpc('noesis_usage_month_summary', {
      p_workspace_id: wsId,
      p_month_start: monthStartIso,
    });
    expect(summary.error).toBeNull();
    expect(summary.data).toEqual([
      { dashboards_count: 0, mav_count: 2, queries_count: 0, cache_hits: 0 },
    ]);

    const seen = await svc.rpc('noesis_has_month_viewer', {
      p_workspace_id: wsId,
      p_month_start: monthStartIso,
      p_viewer_hash: `vh_${runId}_1`,
    });
    expect(seen.error).toBeNull();
    expect(seen.data).toBe(true);

    const unseen = await svc.rpc('noesis_has_month_viewer', {
      p_workspace_id: wsId,
      p_month_start: monthStartIso,
      p_viewer_hash: `vh_${runId}_missing`,
    });
    expect(unseen.error).toBeNull();
    expect(unseen.data).toBe(false);
  });

  it('enforces RLS on noesis_manual_payments and single-use plan activation in noesis_review_manual_payment', async () => {
    const payId = randomUUID();
    const jti = randomUUID();
    const ins = await svc.from('noesis_manual_payments').insert({
      id: payId,
      workspace_id: wsId,
      submitted_by: ownerUser.id,
      submitter_email: ownerUser.email,
      target_plan: 'growth',
      amount_inr: 9999,
      upi_id: 'merchant@upi',
      utr_reference: `UTR_${runId}`,
      proof_filename: 'proof.png',
      proof_mime_type: 'image/png',
      proof_size_bytes: 128,
      proof_sha256: payloadHash,
      status: 'pending',
      review_token_jti: jti,
    });
    expect(ins.error).toBeNull();

    // Workspace member can read their manual payment; stranger sees empty; anon/client inserts rejected
    const ownerRead = await ownerClient.from('noesis_manual_payments').select('id, status').eq('workspace_id', wsId);
    expect(ownerRead.error).toBeNull();
    expect(ownerRead.data).toHaveLength(1);

    const strangerRead = await strangerClient.from('noesis_manual_payments').select('id').eq('workspace_id', wsId);
    expect(strangerRead.error).toBeNull();
    expect(strangerRead.data).toEqual([]);

    expectDenied(await anon.from('noesis_manual_payments').select('id').eq('workspace_id', wsId));
    expectDenied(
      await ownerClient.from('noesis_manual_payments').insert({
        workspace_id: wsId,
        submitter_email: ownerUser.email,
        target_plan: 'growth',
        amount_inr: 9999,
        upi_id: 'forged@upi',
        utr_reference: 'FORGED123',
        proof_filename: 'a.png',
        proof_mime_type: 'image/png',
        proof_size_bytes: 10,
        proof_sha256: payloadHash,
        review_token_jti: jti,
      }),
    );

    // Client cannot execute review RPC directly
    expectDenied(
      await ownerClient.rpc('noesis_review_manual_payment', {
        p_payment_id: payId,
        p_decision: 'approved',
        p_review_jti: jti,
      }),
    );

    // Service role approves with matching jti -> upgrades workspace & records manual_upi subscription
    const approve = await svc.rpc('noesis_review_manual_payment', {
      p_payment_id: payId,
      p_decision: 'approved',
      p_review_jti: jti,
    });
    expect(approve.error).toBeNull();
    expect(approve.data).toMatchObject([{ applied: true, outcome: 'approved', target_plan: 'growth' }]);

    const { data: wsAfter } = await svc.from('noesis_workspaces').select('plan').eq('id', wsId).single();
    expect(wsAfter?.plan).toBe('growth');

    // Replay is rejected safely
    const replay = await svc.rpc('noesis_review_manual_payment', {
      p_payment_id: payId,
      p_decision: 'rejected',
      p_review_jti: jti,
    });
    expect(replay.error).toBeNull();
    expect(replay.data).toMatchObject([{ applied: false, outcome: 'already_reviewed', current_status: 'approved' }]);
  });
});

