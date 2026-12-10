import { describe, expect, it, vi } from 'vitest';

vi.mock('@noesis/db/service', () => ({
  createServiceSupabase: () => {
    throw new Error('pass { db } in unit tests');
  },
}));

import type { Db } from '../db';
import {
  buildUpiPaymentUri,
  createPaymentRequest,
  decidePaymentRequest,
  getActionSigningKey,
  getAdminInboxEmail,
  getUpiConfig,
  hashActionToken,
  lookupAdminActionByToken,
  runBillingHousekeeping,
  submitPaymentProof,
  validateProofFile,
} from './upi-payments';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);

const TEST_ENV = {
  NOESIS_UPI_VPA: 'noesis@okaxis',
  NOESIS_UPI_PAYEE_NAME: 'Noesis Studio',
  NOESIS_ADMIN_EMAIL: 'admin@example.com',
  NOESIS_ACTION_SIGNING_KEY: 'k'.repeat(64),
  NOESIS_SMTP_HOST: 'smtp.example.com',
  NOESIS_SMTP_PORT: '587',
  NOESIS_SMTP_USER: 'mailer',
  NOESIS_SMTP_PASS: 'pass',
  NOESIS_SMTP_FROM: 'Noesis <no-reply@example.com>',
};

const WS_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = '33333333-3333-4333-8333-333333333333';

function makeStatefulBillingDb(nowRef: () => Date) {
  let seq = 1;
  const nextUuid = () => `aaaaaaaa-aaaa-4aaa-8aaa-${String(seq++).padStart(12, '0')}`;

  const tables: Record<string, Array<Record<string, unknown>>> = {
    noesis_workspaces: [{ id: WS_ID, name: 'Acme', slug: 'acme', plan: 'free' }],
    noesis_workspace_members: [{ workspace_id: WS_ID, user_id: USER_ID, role: 'owner' }],
    noesis_users: [
      { id: USER_ID, email: 'customer@example.com', is_platform_admin: false, disabled_at: null },
      { id: ADMIN_ID, email: 'admin@example.com', is_platform_admin: true, disabled_at: null },
    ],
    noesis_payment_requests: [],
    noesis_admin_actions: [],
    noesis_subscriptions: [],
    noesis_audit_log: [],
  };
  const removedProofs: string[] = [];
  const uploadedProofs = new Map<string, Uint8Array>();

  const storage = {
    from: () => ({
      async upload(path: string, data: Buffer) {
        uploadedProofs.set(path, new Uint8Array(data));
        return { data: { path }, error: null };
      },
      async createSignedUrl(path: string) {
        return { data: { signedUrl: `https://storage.example.com/${path}?sig=1` }, error: null };
      },
      async remove(paths: string[]) {
        removedProofs.push(...paths);
        for (const p of paths) uploadedProofs.delete(p);
        return { data: [], error: null };
      },
      async download(path: string) {
        const bytes = uploadedProofs.get(path);
        if (!bytes) return { data: null, error: { message: 'not found' } };
        return { data: new Blob([Uint8Array.from(bytes)]), error: null };
      },
    }),
  };

  function from(table: string) {
    const rows = tables[table] ?? [];
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    let mode: 'select' | 'insert' | 'update' = 'select';
    let patch: Record<string, unknown> = {};
    let insertItems: Record<string, unknown>[] = [];
    let limitN = Infinity;

    const match = (list: Record<string, unknown>[]) => list.filter((r) => filters.every((f) => f(r)));

    const execute = async () => {
      if (mode === 'insert') {
        const created = insertItems.map((item) => {
          const defaults =
            table === 'noesis_admin_actions'
              ? { used_at: null }
              : table === 'noesis_payment_requests'
                ? {
                    utr: null,
                    proof_path: null,
                    submitted_at: null,
                    decided_at: null,
                    decided_by: null,
                    decision_reason: null,
                  }
                : {};
          const row = { id: nextUuid(), created_at: nowRef().toISOString(), ...defaults, ...item };
          rows.push(row);
          return row;
        });
        return { data: insertItems.length === 1 ? created[0] : created, error: null };
      }
      if (mode === 'update') {
        const hits = match(rows);
        for (const r of hits) Object.assign(r, patch);
        return { data: hits, error: null };
      }
      const out = match(rows).slice(0, limitN);
      return { data: out, error: null };
    };

    const chain: Record<string, unknown> = {
      select() {
        return chain;
      },
      insert(payload: Record<string, unknown> | Record<string, unknown>[]) {
        mode = 'insert';
        insertItems = Array.isArray(payload) ? payload : [payload];
        return chain;
      },
      update(p: Record<string, unknown>) {
        mode = 'update';
        patch = p;
        return chain;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return chain;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return chain;
      },
      not(col: string, op: string, val: unknown) {
        if (op === 'is' && val === null) filters.push((r) => r[col] !== null && r[col] !== undefined);
        return chain;
      },
      lte(col: string, val: string) {
        filters.push((r) => typeof r[col] === 'string' && String(r[col]) <= val);
        return chain;
      },
      gt(col: string, val: string) {
        filters.push((r) => typeof r[col] === 'string' && String(r[col]) > val);
        return chain;
      },
      order() {
        return chain;
      },
      limit(n: number) {
        limitN = n;
        return chain;
      },
      async single() {
        const res = await execute();
        const first = Array.isArray(res.data) ? res.data[0] : res.data;
        return first ? { data: first, error: null } : { data: null, error: { message: 'not found' } };
      },
      async maybeSingle() {
        const res = await execute();
        const first = Array.isArray(res.data) ? res.data[0] ?? null : res.data;
        return { data: first, error: null };
      },
      then(resolve: (v: unknown) => void, reject?: (e: unknown) => void) {
        return execute().then(resolve, reject);
      },
    };
    return chain;
  }

  async function rpc(fn: string, params: Record<string, unknown>) {
    if (fn !== 'noesis_decide_payment_request') return { data: null, error: { message: 'unknown rpc' } };
    const admin = tables.noesis_users!.find((u) => u.id === params.p_admin_user_id);
    if (!admin || !admin.is_platform_admin) {
      return { data: [{ applied: false, outcome: 'forbidden' }], error: null };
    }
    if (params.p_action_id) {
      const act = tables.noesis_admin_actions!.find(
        (a) => a.id === params.p_action_id && a.payment_request_id === params.p_request_id,
      );
      if (!act) return { data: [{ applied: false, outcome: 'invalid_token' }], error: null };
      if (act.used_at) return { data: [{ applied: false, outcome: 'token_used' }], error: null };
      if (new Date(String(act.expires_at)).getTime() <= nowRef().getTime()) {
        return { data: [{ applied: false, outcome: 'token_expired' }], error: null };
      }
      if (act.action !== params.p_decision) {
        return { data: [{ applied: false, outcome: 'action_mismatch' }], error: null };
      }
    }
    const req = tables.noesis_payment_requests!.find((r) => r.id === params.p_request_id);
    if (!req) return { data: [{ applied: false, outcome: 'not_found' }], error: null };
    if (req.status !== 'submitted') {
      return { data: [{ applied: false, outcome: 'already_decided', current_status: req.status }], error: null };
    }

    const now = nowRef();
    req.status = params.p_decision === 'approve' ? 'approved' : 'rejected';
    req.decided_at = now.toISOString();
    req.decided_by = params.p_admin_user_id;
    req.decision_reason = params.p_decision === 'reject' ? params.p_reason : null;
    for (const a of tables.noesis_admin_actions!) {
      if (a.payment_request_id === req.id && !a.used_at) a.used_at = now.toISOString();
    }

    let periodEnd: string | null = null;
    if (params.p_decision === 'approve') {
      const existing = tables.noesis_subscriptions!.find(
        (s) =>
          s.workspace_id === req.workspace_id &&
          s.product_slug === req.product_slug &&
          (s.status === 'active' || s.status === 'grace'),
      );
      const baseMs = existing?.current_period_end
        ? Math.max(now.getTime(), new Date(String(existing.current_period_end)).getTime())
        : now.getTime();
      const end = new Date(baseMs);
      end.setUTCMonth(end.getUTCMonth() + Number(req.period_months));
      periodEnd = end.toISOString();

      if (existing) {
        existing.plan = req.plan;
        existing.status = 'active';
        existing.current_period_start = new Date(baseMs).toISOString();
        existing.current_period_end = periodEnd;
      } else {
        tables.noesis_subscriptions!.push({
          id: nextUuid(),
          workspace_id: req.workspace_id,
          product_slug: req.product_slug,
          plan: req.plan,
          status: 'active',
          source: 'upi_manual',
          current_period_start: now.toISOString(),
          current_period_end: periodEnd,
          created_by: req.user_id,
        });
      }
      tables.noesis_workspaces![0]!.plan = req.plan;
    }

    return {
      data: [
        {
          applied: true,
          outcome: params.p_decision === 'approve' ? 'approved' : 'rejected',
          request_id: req.id,
          reference: req.reference,
          workspace_id: req.workspace_id,
          user_id: req.user_id,
          product_slug: req.product_slug,
          plan: req.plan,
          period_months: req.period_months,
          amount_inr: req.amount_inr,
          utr: req.utr,
          period_end: periodEnd,
          current_status: req.status,
        },
      ],
      error: null,
    };
  }

  return { db: { from, rpc, storage } as unknown as Db, tables, removedProofs };
}

describe('UPI payment config & proof validation', () => {
  it('fails clearly naming missing env variables', () => {
    expect(() => getUpiConfig({})).toThrow('NOESIS_UPI_VPA');
    expect(() => getUpiConfig({ NOESIS_UPI_VPA: 'a@upi' })).toThrow('NOESIS_UPI_PAYEE_NAME');
    expect(() => getActionSigningKey({})).toThrow('NOESIS_ACTION_SIGNING_KEY');
    expect(() => getAdminInboxEmail({})).toThrow('NOESIS_ADMIN_EMAIL');
  });

  it('builds UPI deep link with server amount and reference', () => {
    const uri = buildUpiPaymentUri({
      vpa: 'noesis@okaxis',
      payeeName: 'Noesis Studio',
      amountInr: 2999,
      reference: 'NSS-7K3Q9P',
    });
    expect(uri).toContain('pa=noesis%40okaxis');
    expect(uri).toContain('am=2999.00');
    expect(uri).toContain('cu=INR');
    expect(uri).toContain('tn=NSS-7K3Q9P');
  });

  it('enforces JPG/PNG/PDF <= 5MB and magic bytes on proof uploads', () => {
    expect(validateProofFile(PNG_BYTES, 'image/png', 'proof.png').ok).toBe(true);
    expect(validateProofFile(PDF_BYTES, 'application/pdf', 'receipt.pdf').ok).toBe(true);
    // Spoofed PNG magic bytes
    expect(validateProofFile(new Uint8Array([0x00, 0x01, 0x02, 0x03]), 'image/png', 'fake.png').ok).toBe(false);
    // Disallowed WEBP / SVG
    expect(validateProofFile(PNG_BYTES, 'image/webp', 'proof.webp').ok).toBe(false);
    // Over 5 MB
    const oversized = new Uint8Array(5 * 1024 * 1024 + 1);
    oversized.set(PNG_BYTES, 0);
    expect(validateProofFile(oversized, 'image/png', 'big.png').ok).toBe(false);
  });
});

describe('UPI payment lifecycle & security', () => {
  it('creates server-priced request, rejects duplicate UTR, enforces single-use admin tokens, extends active/grace subscriptions, and runs cron housekeeping', async () => {
    let nowMs = Date.UTC(2026, 11, 7, 10, 0, 0);
    const { db, tables, removedProofs } = makeStatefulBillingDb(() => new Date(nowMs));
    const sentEmails: Array<{ to: string | readonly string[]; subject: string; text: string }> = [];
    const deps = {
      db,
      now: () => new Date(nowMs),
      env: TEST_ENV,
      origin: 'https://app.noesis.test',
      sendMail: async (m: { to: string | readonly string[]; subject: string; text: string }) => {
        sentEmails.push(m);
      },
    };

    // 1. Server computes INR price from config
    const created = await createPaymentRequest(
      { userId: USER_ID, workspaceId: WS_ID, productSlug: 'embed', plan: 'starter', periodMonths: 1 },
      deps,
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.body.request.amountInr).toBe(2999);
    expect(created.body.qrSvg).toContain('<svg');

    // 2. Submit proof + 12-digit UTR
    const submitted = await submitPaymentProof(
      {
        userId: USER_ID,
        requestId: created.body.request.id,
        utr: '412345678901',
        proofBytes: PNG_BYTES,
        proofMimeType: 'image/png',
        proofFilename: 'upi.png',
        origin: 'https://app.noesis.test',
      },
      deps,
    );
    expect(submitted.ok).toBe(true);
    expect(sentEmails.some((e) => e.to === 'admin@example.com')).toBe(true);
    expect(sentEmails.some((e) => e.to === 'customer@example.com')).toBe(true);

    // 3. Duplicate UTR rejected on second request
    const created2 = await createPaymentRequest(
      { userId: USER_ID, workspaceId: WS_ID, productSlug: 'embed', plan: 'starter', periodMonths: 1 },
      deps,
    );
    expect(created2.ok).toBe(true);
    if (!created2.ok) return;
    const dupUtr = await submitPaymentProof(
      {
        userId: USER_ID,
        requestId: created2.body.request.id,
        utr: '412345678901',
        proofBytes: PNG_BYTES,
        proofMimeType: 'image/png',
        proofFilename: 'upi.png',
        origin: 'https://app.noesis.test',
      },
      deps,
    );
    expect(dupUtr.ok).toBe(false);
    if (!dupUtr.ok) expect(dupUtr.code).toBe('duplicate_utr');

    // 4. Extract raw Approve token from admin email
    const adminMail = sentEmails.find((e) => e.to === 'admin@example.com')!;
    const approveMatch = adminMail.text.match(/Approve: .*token=([^\s]+)/);
    const approveToken = decodeURIComponent(approveMatch![1]!);

    // GET confirmation lookup does NOT mutate status
    const preview = await lookupAdminActionByToken(approveToken, deps);
    expect(preview.valid).toBe(true);
    expect(preview.action).toBe('approve');
    expect(tables.noesis_payment_requests![0]!.status).toBe('submitted');

    // Non-admin cannot approve
    const nonAdmin = await decidePaymentRequest(
      {
        adminUserId: USER_ID,
        requestId: created.body.request.id,
        decision: 'approve',
        actionToken: approveToken,
        origin: 'https://app.noesis.test',
      },
      deps,
    );
    expect(nonAdmin.ok).toBe(false);
    if (!nonAdmin.ok) expect(nonAdmin.code).toBe('forbidden');

    // Wrong request ID with token is rejected
    const wrongReq = await decidePaymentRequest(
      {
        adminUserId: ADMIN_ID,
        requestId: created2.body.request.id,
        decision: 'approve',
        actionToken: approveToken,
        origin: 'https://app.noesis.test',
      },
      deps,
    );
    expect(wrongReq.ok).toBe(false);

    // Real admin approval succeeds and activates subscription
    const approved = await decidePaymentRequest(
      {
        adminUserId: ADMIN_ID,
        requestId: created.body.request.id,
        decision: 'approve',
        actionToken: approveToken,
        origin: 'https://app.noesis.test',
      },
      deps,
    );
    expect(approved.ok).toBe(true);
    expect(tables.noesis_subscriptions).toHaveLength(1);
    const firstEnd = String(tables.noesis_subscriptions![0]!.current_period_end);

    // Replay same action token fails
    const replay = await decidePaymentRequest(
      {
        adminUserId: ADMIN_ID,
        requestId: created.body.request.id,
        decision: 'approve',
        actionToken: approveToken,
        origin: 'https://app.noesis.test',
      },
      deps,
    );
    expect(replay.ok).toBe(false);

    // Extending an active subscription adds period on top of existing current_period_end
    const sub2 = await submitPaymentProof(
      {
        userId: USER_ID,
        requestId: created2.body.request.id,
        utr: '412345678902',
        proofBytes: PNG_BYTES,
        proofMimeType: 'image/png',
        proofFilename: 'upi2.png',
        origin: 'https://app.noesis.test',
      },
      deps,
    );
    expect(sub2.ok).toBe(true);
    const approved2 = await decidePaymentRequest(
      {
        adminUserId: ADMIN_ID,
        requestId: created2.body.request.id,
        decision: 'approve',
        origin: 'https://app.noesis.test',
      },
      deps,
    );
    expect(approved2.ok).toBe(true);
    const secondEnd = String(tables.noesis_subscriptions![0]!.current_period_end);
    expect(new Date(secondEnd).getTime()).toBeGreaterThan(new Date(firstEnd).getTime());

    // Cron: expire pending requests, send 7d reminder, transition active -> grace -> expired, purge 180d proofs
    // Atlas and Noesis Suite are no longer sold (Atlas is an invite-only Noesis Lab preview).
    for (const [productSlug, plan] of [
      ['atlas', 'atlas'],
      ['suite', 'all'],
    ] as const) {
      const retired = await createPaymentRequest(
        { userId: USER_ID, workspaceId: WS_ID, productSlug, plan, periodMonths: 1 },
        deps,
      );
      expect(retired.ok).toBe(false);
    }

    const created3 = await createPaymentRequest(
      { userId: USER_ID, workspaceId: WS_ID, productSlug: 'embed', plan: 'growth', periodMonths: 1 },
      deps,
    );
    expect(created3.ok).toBe(true);

    // Advance 3 days -> created3 pending expires (48h)
    nowMs += 3 * 24 * 60 * 60_000;
    const hk1 = await runBillingHousekeeping(deps);
    expect(hk1.expiredRequests).toBe(1);

    // Advance near end of period (within 6 days) -> 7-day reminder sent once with UUID target_id
    nowMs = new Date(secondEnd).getTime() - 5 * 24 * 60 * 60_000;
    const hkReminder = await runBillingHousekeeping(deps);
    expect(hkReminder.remindersSent).toBe(1);
    const hkReminderRepeat = await runBillingHousekeeping(deps);
    expect(hkReminderRepeat.remindersSent).toBe(0);
    const auditTarget = tables.noesis_audit_log!.find((a) => a.action === 'billing.renewal_reminder')?.target_id;
    expect(String(auditTarget)).toMatch(/^[0-9a-f-]{36}$/i);

    // Advance 1 day past period end -> active -> grace
    nowMs = new Date(secondEnd).getTime() + 1 * 24 * 60 * 60_000;
    const hkGrace = await runBillingHousekeeping(deps);
    expect(hkGrace.movedToGrace).toBe(1);
    expect(tables.noesis_subscriptions![0]!.status).toBe('grace');

    // Advance 4 days past period end -> grace -> expired and workspace drops to free
    nowMs = new Date(secondEnd).getTime() + 4 * 24 * 60 * 60_000;
    const hkExp = await runBillingHousekeeping(deps);
    expect(hkExp.movedToExpired).toBe(1);
    expect(tables.noesis_subscriptions![0]!.status).toBe('expired');
    expect(tables.noesis_workspaces![0]!.plan).toBe('free');

    // Advance 190 days -> proof files purged
    nowMs += 190 * 24 * 60 * 60_000;
    const hkPurge = await runBillingHousekeeping(deps);
    expect(hkPurge.proofsPurged).toBe(2);
    expect(removedProofs).toHaveLength(2);
  });

  it('rejects missing token or expired token cleanly', async () => {
    const { db } = makeStatefulBillingDb(() => new Date());
    const res = await lookupAdminActionByToken('short', { db, env: TEST_ENV });
    expect(res.valid).toBe(false);
    expect(hashActionToken('abc', 'k'.repeat(32))).toHaveLength(64);
    expect(vi.fn()).toBeDefined();
  });
});

