import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@noesis/db/service', () => ({
  createServiceSupabase: () => {
    throw new Error('pass { db } in unit tests');
  },
}));

const caller = { userId: '22222222-2222-4222-8222-222222222222', via: 'session' as const };
vi.mock('@noesis/lineage-server/auth', () => ({
  resolveCaller: vi.fn(async () => caller),
}));

import { LINEAGE_PLAN_DEFINITIONS } from '@noesis/shared';
import { createBillingHandlers } from './handlers';
import { affectsWorkspacePlan, planDefinitionForName, resolveServerPlan } from './plans-config';
import { makeFakeBillingDb } from './test-fakes';
import {
  billingUrlFor,
  createPaymentRequest,
  decidePaymentRequest,
  runBillingHousekeeping,
  toPaymentRequestDto,
  type DecisionRpcRow,
} from './upi-payments';

const WS = '11111111-1111-4111-8111-111111111111';
const USER = caller.userId;
const ADMIN = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-11T00:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

const ENV = {
  NOESIS_UPI_VPA: 'noesis@okaxis',
  NOESIS_UPI_PAYEE_NAME: 'Noesis Studio',
  NOESIS_ADMIN_EMAIL: 'admin@example.com',
  NOESIS_ACTION_SIGNING_KEY: 'k'.repeat(64),
  NEXT_PUBLIC_LINEAGE_APP_URL: 'https://lineage.example.com',
};

function baseTables() {
  return {
    noesis_workspaces: [{ id: WS, name: 'Acme', slug: 'acme', plan: 'free' }],
    noesis_workspace_members: [{ workspace_id: WS, user_id: USER, role: 'owner' }],
    noesis_users: [
      { id: USER, email: 'customer@example.com', is_platform_admin: false, disabled_at: null },
      { id: ADMIN, email: 'admin@example.com', is_platform_admin: true, disabled_at: null },
    ],
    noesis_payment_requests: [] as Record<string, unknown>[],
    noesis_admin_actions: [] as Record<string, unknown>[],
    noesis_subscriptions: [] as Record<string, unknown>[],
    noesis_audit_log: [] as Record<string, unknown>[],
  };
}

describe('server-computed amounts for Lineage plans', () => {
  it.each([
    ['lineage_pro', 1, 1499],
    ['lineage_pro', 3, 4497],
    ['lineage_team', 1, 4999],
    ['lineage_team', 12, 59988],
  ])('%s for %i month(s) is charged %i from the catalog', async (plan, months, amount) => {
    const { db, tables } = makeFakeBillingDb(baseTables());
    const res = await createPaymentRequest(
      { userId: USER, workspaceId: WS, productSlug: 'lineage', plan, periodMonths: months },
      { db, env: ENV, now: () => NOW },
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.body.request.amountInr).toBe(amount);
    expect(res.body.request.planName).toBe(planDefinitionForName(plan).name);
    expect(res.body.upiUri).toContain(`am=${amount.toFixed(2)}`);
    expect(tables.noesis_payment_requests).toHaveLength(1);
    expect(tables.noesis_payment_requests?.[0]).toMatchObject({ product_slug: 'lineage', plan, amount_inr: amount });
  });

  it('catalog prices are the proposed 1499 and 4999', () => {
    expect(resolveServerPlan('lineage', 'lineage_pro')?.monthlyInr).toBe(LINEAGE_PLAN_DEFINITIONS.lineage_pro.monthlyInr);
    expect(resolveServerPlan('lineage', 'LINEAGE_TEAM')?.monthlyInr).toBe(4999);
  });

  it('the free plan cannot be bought and nothing is written', async () => {
    const { db, tables } = makeFakeBillingDb(baseTables());
    expect(resolveServerPlan('lineage', 'lineage_free')).toBeNull();
    const res = await createPaymentRequest(
      { userId: USER, workspaceId: WS, productSlug: 'lineage', plan: 'lineage_free' },
      { db, env: ENV, now: () => NOW },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('validation_failed');
    expect(tables.noesis_payment_requests).toHaveLength(0);
  });

  it('plans cannot be crossed between products', async () => {
    expect(resolveServerPlan('lineage', 'starter')).toBeNull();
    expect(resolveServerPlan('embed', 'lineage_pro')).toBeNull();
    expect(resolveServerPlan('lineage', 'test_1inr', { NOESIS_ENABLE_TEST_PLAN: '1' })).toBeNull();
  });

  it('members below admin cannot request a payment', async () => {
    const t = baseTables();
    t.noesis_workspace_members[0]!.role = 'editor';
    const { db, tables } = makeFakeBillingDb(t);
    const res = await createPaymentRequest(
      { userId: USER, workspaceId: WS, productSlug: 'lineage', plan: 'lineage_pro' },
      { db, env: ENV, now: () => NOW },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(403);
    expect(tables.noesis_payment_requests).toHaveLength(0);
  });

  it('the DTO resolves Lineage plan names', () => {
    const dto = toPaymentRequestDto({
      id: 'x',
      reference: 'NSS-ABC234',
      workspace_id: WS,
      user_id: USER,
      product_slug: 'lineage',
      plan: 'lineage_team',
      period_months: 1,
      amount_inr: '4999.00',
      status: 'pending',
      utr: null,
      proof_path: null,
      submitted_at: null,
      decided_at: null,
      decided_by: null,
      decision_reason: null,
      expires_at: NOW.toISOString(),
      created_at: NOW.toISOString(),
    });
    expect(dto.planName).toBe('Lineage Team');
    expect(dto.amountInr).toBe(4999);
  });
});

describe('payment-request route handler', () => {
  let h: ReturnType<typeof createBillingHandlers>;
  let tables: ReturnType<typeof baseTables>;

  beforeEach(() => {
    const fake = makeFakeBillingDb(baseTables());
    tables = fake.tables as ReturnType<typeof baseTables>;
    h = createBillingHandlers({
      adminOrigin: () => 'https://app.example.com',
      deps: () => ({ db: fake.db, env: ENV, now: () => NOW }),
    });
  });

  const post = (body: unknown) =>
    new Request('https://lineage.example.com/api/v1/billing/requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  it('prices lineage_pro from the catalog', async () => {
    const res = await h.createRequest(post({ workspaceId: WS, productSlug: 'lineage', plan: 'lineage_pro', periodMonths: 1 }));
    expect(res.status).toBe(201);
    const body = (await res.json()) as { request: { amountInr: number } };
    expect(body.request.amountInr).toBe(1499);
  });

  it('a client-sent price is rejected and never used', async () => {
    for (const extra of [{ amountInr: 1 }, { amount: 1 }, { monthlyInr: 1 }, { price: 1 }]) {
      const res = await h.createRequest(
        post({ workspaceId: WS, productSlug: 'lineage', plan: 'lineage_pro', periodMonths: 1, ...extra }),
      );
      expect(res.status).toBe(400);
    }
    expect(tables.noesis_payment_requests).toHaveLength(0);
  });

  it('refuses the free plan with 400', async () => {
    const res = await h.createRequest(post({ workspaceId: WS, productSlug: 'lineage', plan: 'lineage_free' }));
    expect(res.status).toBe(400);
    expect(tables.noesis_payment_requests).toHaveLength(0);
  });
});

/** Mirrors the guard in supabase/migrations/20261211000100_noesis_lineage_billing_guard.sql. */
function approveLikeSql(t: ReturnType<typeof baseTables>, req: Record<string, unknown>): void {
  t.noesis_subscriptions.push({
    id: `sub-${t.noesis_subscriptions.length + 1}`,
    workspace_id: req.workspace_id,
    product_slug: req.product_slug,
    plan: req.plan,
    status: 'active',
    current_period_end: new Date(NOW.getTime() + 30 * DAY).toISOString(),
    created_by: req.user_id,
  });
  if (affectsWorkspacePlan(String(req.product_slug), String(req.plan))) {
    t.noesis_workspaces[0]!.plan = String(req.plan);
  }
}

describe('approval and the workspace plan', () => {
  const migration = readFileSync(
    join(__dirname, '../../../supabase/migrations/20261211000100_noesis_lineage_billing_guard.sql'),
    'utf8',
  );

  it('the migration guards the workspace-plan update by product and plan, and inserts the (workspace, product) subscription', () => {
    expect(migration).toContain("if v_req.product_slug <> 'lineage' and v_req.plan in ('starter', 'growth', 'atlas', 'all') then");
    // The only write to noesis_workspaces.plan is inside that guard.
    expect(migration.match(/update public\.noesis_workspaces/g)).toHaveLength(1);
    expect(migration.indexOf('update public.noesis_workspaces')).toBeGreaterThan(migration.indexOf("v_req.product_slug <> 'lineage'"));
    expect(migration).toContain('insert into public.noesis_subscriptions');
    expect(migration).toMatch(/s\.product_slug = v_req\.product_slug/);
    expect(migration).toContain('security invoker');
    expect(migration).toContain('grant execute on function public.noesis_decide_payment_request(uuid, uuid, text, text, uuid) to service_role');
  });

  it('only Embed, Atlas and Suite plans change the workspace plan', () => {
    expect(affectsWorkspacePlan('embed', 'starter')).toBe(true);
    expect(affectsWorkspacePlan('embed', 'growth')).toBe(true);
    expect(affectsWorkspacePlan('atlas', 'atlas')).toBe(true);
    expect(affectsWorkspacePlan('suite', 'all')).toBe(true);
    expect(affectsWorkspacePlan('lineage', 'lineage_pro')).toBe(false);
    expect(affectsWorkspacePlan('lineage', 'lineage_team')).toBe(false);
    // Even a hostile (lineage, growth) pair cannot touch it.
    expect(affectsWorkspacePlan('lineage', 'growth')).toBe(false);
  });

  it('approving a lineage request creates (workspace, lineage) and leaves noesis_workspaces.plan unchanged', async () => {
    const t = baseTables();
    t.noesis_workspaces[0]!.plan = 'growth'; // an Embed plan already on the workspace
    t.noesis_payment_requests.push({
      id: 'req-1',
      reference: 'NSS-ABC234',
      workspace_id: WS,
      user_id: USER,
      product_slug: 'lineage',
      plan: 'lineage_pro',
      period_months: 1,
      amount_inr: 1499,
      status: 'submitted',
      utr: '412345678901',
      expires_at: new Date(NOW.getTime() + DAY).toISOString(),
    });
    const sent: { to: string; subject: string; text: string }[] = [];
    const { db } = makeFakeBillingDb(t, {
      rpc: async (fn, params) => {
        expect(fn).toBe('noesis_decide_payment_request');
        const req = t.noesis_payment_requests.find((r) => r.id === params.p_request_id)!;
        req.status = 'approved';
        approveLikeSql(t, req);
        const row: DecisionRpcRow = {
          applied: true,
          outcome: 'approved',
          request_id: 'req-1',
          reference: 'NSS-ABC234',
          workspace_id: WS,
          user_id: USER,
          product_slug: 'lineage',
          plan: 'lineage_pro',
          period_months: 1,
          amount_inr: 1499,
          utr: '412345678901',
          period_end: new Date(NOW.getTime() + 30 * DAY).toISOString(),
          current_status: 'approved',
        };
        return { data: [row], error: null };
      },
    });
    const res = await decidePaymentRequest(
      { adminUserId: ADMIN, requestId: 'req-1', decision: 'approve', origin: 'https://app.example.com' },
      {
        db,
        env: { ...ENV, NOESIS_SMTP_HOST: 'smtp.example.com' },
        now: () => NOW,
        sendMail: async (m) => {
          sent.push({ to: String(m.to), subject: m.subject, text: String(m.text ?? '') });
        },
      },
    );
    expect(res.ok).toBe(true);
    expect(t.noesis_subscriptions).toHaveLength(1);
    expect(t.noesis_subscriptions[0]).toMatchObject({ workspace_id: WS, product_slug: 'lineage', plan: 'lineage_pro', status: 'active' });
    expect(t.noesis_workspaces[0]!.plan).toBe('growth');
    // The customer is sent to the Lineage billing page, not the console.
    expect(sent[0]?.text).toContain('https://lineage.example.com/w/acme/billing');
  });

  it('billingUrlFor sends Lineage customers to the Lineage app and others to the console', () => {
    expect(billingUrlFor('lineage', 'acme', 'https://app.example.com', ENV)).toBe('https://lineage.example.com/w/acme/billing');
    expect(billingUrlFor('lineage', undefined, 'https://app.example.com', ENV)).toBe('https://lineage.example.com/pricing');
    expect(billingUrlFor('embed', 'acme', 'https://app.example.com', ENV)).toBe('https://app.example.com/app/acme/settings/billing');
    expect(billingUrlFor('embed', undefined, 'https://app.example.com', ENV)).toBe('https://app.example.com/app');
  });
});

describe('billing housekeeping never changes the workspace plan for lineage', () => {
  const pastEnd = new Date(NOW.getTime() - 5 * DAY).toISOString();

  it('a lapsed lineage subscription moves to expired but leaves an operator-granted workspace plan alone', async () => {
    const t = baseTables();
    t.noesis_workspaces[0]!.plan = 'atlas'; // granted by pnpm atlas:grant, no Atlas subscription row
    t.noesis_subscriptions.push({
      id: 'sub-l',
      workspace_id: WS,
      product_slug: 'lineage',
      plan: 'lineage_pro',
      status: 'grace',
      current_period_end: pastEnd,
    });
    const { db } = makeFakeBillingDb(t);
    const summary = await runBillingHousekeeping({ db, env: ENV, now: () => NOW });
    expect(summary.movedToExpired).toBe(1);
    expect(t.noesis_subscriptions[0]!.status).toBe('expired');
    expect(t.noesis_workspaces[0]!.plan).toBe('atlas');
    expect(t.noesis_audit_log).toHaveLength(0);
  });

  it('an active lineage subscription does not keep or raise the workspace plan when an Embed subscription expires', async () => {
    const t = baseTables();
    t.noesis_workspaces[0]!.plan = 'growth';
    t.noesis_subscriptions.push(
      { id: 'sub-e', workspace_id: WS, product_slug: 'embed', plan: 'growth', status: 'grace', current_period_end: pastEnd },
      {
        id: 'sub-l',
        workspace_id: WS,
        product_slug: 'lineage',
        plan: 'lineage_team',
        status: 'active',
        current_period_end: new Date(NOW.getTime() + 20 * DAY).toISOString(),
      },
    );
    const { db } = makeFakeBillingDb(t);
    await runBillingHousekeeping({ db, env: ENV, now: () => NOW });
    expect(t.noesis_workspaces[0]!.plan).toBe('free');
    expect(t.noesis_subscriptions.find((s) => s.id === 'sub-l')!.status).toBe('active');
  });

  it('an Embed expiry still drops the workspace to free as before', async () => {
    const t = baseTables();
    t.noesis_workspaces[0]!.plan = 'starter';
    t.noesis_subscriptions.push({
      id: 'sub-e',
      workspace_id: WS,
      product_slug: 'embed',
      plan: 'starter',
      status: 'grace',
      current_period_end: pastEnd,
    });
    const { db } = makeFakeBillingDb(t);
    await runBillingHousekeeping({ db, env: ENV, now: () => NOW });
    expect(t.noesis_workspaces[0]!.plan).toBe('free');
    expect(t.noesis_audit_log).toHaveLength(1);
  });

  it('active to grace uses the generic path for lineage', async () => {
    const t = baseTables();
    t.noesis_subscriptions.push({
      id: 'sub-l',
      workspace_id: WS,
      product_slug: 'lineage',
      plan: 'lineage_pro',
      status: 'active',
      current_period_end: new Date(NOW.getTime() - DAY).toISOString(),
    });
    const { db } = makeFakeBillingDb(t);
    const summary = await runBillingHousekeeping({ db, env: ENV, now: () => NOW });
    expect(summary.movedToGrace).toBe(1);
    expect(t.noesis_subscriptions[0]!.status).toBe('grace');
  });

  it('renewal reminders for lineage name the Lineage plan and link to the Lineage billing page', async () => {
    const t = baseTables();
    t.noesis_subscriptions.push({
      id: 'sub-l',
      workspace_id: WS,
      product_slug: 'lineage',
      plan: 'lineage_pro',
      status: 'active',
      current_period_end: new Date(NOW.getTime() + 2 * DAY).toISOString(),
      created_by: USER,
    });
    const sent: string[] = [];
    const { db } = makeFakeBillingDb(t);
    const summary = await runBillingHousekeeping({
      db,
      env: ENV,
      now: () => NOW,
      sendMail: async (m) => {
        sent.push(`${m.subject}\n${m.text ?? ''}`);
      },
    });
    expect(summary.remindersSent).toBe(1);
    expect(sent[0]).toContain('Lineage Pro');
    expect(sent[0]).toContain('https://lineage.example.com/w/acme/billing');
  });
});
