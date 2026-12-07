import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import QRCode from 'qrcode';
import { createServiceSupabase } from '@noesis/db/service';
import {
  getPlanDefinition,
  ManualEmailStatus,
  ManualPaymentFieldsSchema,
  ManualPaymentStatus,
  PaidPlanSlug,
  type ManualPaymentSubmission,
  type ManualUpiConfig,
  type ManualUpiQrResponse,
  type PaidPlanSlug as PaidPlan,
} from '@noesis/shared';
import { lightColors } from '@noesis/ui/tokens';
import type { Db } from '../db';
import { fail, ok, requireRole, type EResult } from '../embed/result';
import { getEmailConfig, isEmailConfigured, sendSmtpMail, type SendMailFn } from '../reports/mailer';

export const DEFAULT_ADMIN_EMAIL = 'rushilsalian13@gmail.com';
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const TOKEN_TTL_MS = 7 * 24 * 3600 * 1000;

export const ALLOWED_PROOF_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);

interface ManualPaymentRow {
  id: string;
  workspace_id: string;
  target_plan: string;
  amount_inr: number;
  utr_reference: string;
  proof_filename: string;
  status: string;
  reviewer_note: string | null;
  reviewed_at: string | null;
  reviewed_email_status: string;
  created_at: string;
}

interface ReviewRpcRow {
  applied: boolean;
  outcome: string;
  workspace_id: string | null;
  target_plan: string | null;
  submitter_email: string | null;
  utr_reference: string | null;
  amount_inr: number | null;
  current_status: string | null;
}

export interface ManualUpiDeps {
  db?: Db;
  now?: () => Date;
  sendMail?: SendMailFn;
  origin?: string;
}

interface QueryChain {
  select: (cols?: string) => QueryChain;
  insert: (row: unknown) => QueryChain & PromiseLike<{ data: unknown; error: unknown }>;
  update: (patch: unknown) => QueryChain;
  delete: () => QueryChain;
  eq: (col: string, val: unknown) => QueryChain & PromiseLike<{ data: unknown; error: unknown }>;
  order: (col: string, opts?: { ascending?: boolean }) => QueryChain;
  limit: (n: number) => Promise<{ data: unknown; error: unknown }>;
}

interface LooseDb {
  from: (table: string) => QueryChain;
  rpc: (fn: string, params: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  auth: {
    admin: {
      getUserById: (id: string) => Promise<{ data: { user: { email?: string | null } | null } | null }>;
    };
  };
}

function asLooseDb(db: Db): LooseDb {
  return db as unknown as LooseDb;
}

function resolveDb(deps?: ManualUpiDeps): Db {
  return deps?.db ?? (createServiceSupabase() as unknown as Db);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getManualUpiConfig(env: Record<string, string | undefined> = process.env): ManualUpiConfig {
  const upiId = env.MANUAL_UPI_ID?.trim() || null;
  const payeeName = env.MANUAL_UPI_NAME?.trim() || 'Noesis Analytics';
  const adminEmail = env.BILLING_ADMIN_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL;
  return {
    enabled: Boolean(upiId),
    upiId,
    payeeName,
    adminEmail,
    emailConfigured: isEmailConfigured(env),
  };
}

export function getApprovalSecret(env: Record<string, string | undefined> = process.env): string | null {
  const raw =
    env.BILLING_APPROVAL_SECRET?.trim() ||
    env.CRON_SECRET?.trim() ||
    env.SUPABASE_SECRET_KEY?.trim() ||
    '';
  if (!raw) return null;
  return `noesis:manual_payment_review:v1:${raw}`;
}

export function buildUpiPaymentUri(args: {
  upiId: string;
  payeeName: string;
  amountInr: number;
  planName: string;
}): string {
  const params = new URLSearchParams({
    pa: args.upiId,
    pn: args.payeeName,
    am: `${args.amountInr}.00`,
    cu: 'INR',
    tn: `Noesis ${args.planName}`,
  });
  return `upi://pay?${params.toString()}`;
}

export async function generateUpiQrSvg(upiUri: string): Promise<string> {
  return QRCode.toString(upiUri, {
    type: 'svg',
    width: 220,
    margin: 1,
    color: {
      dark: lightColors.foreground,
      light: lightColors.surface,
    },
  });
}

export function sanitizeProofFilename(raw: string): string {
  const base = raw.split(/[/\\]/).pop()?.trim() || 'payment-proof';
  const clean = base.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
  return clean || 'payment-proof';
}

/** Verifies file size, allowed MIME type, and file header magic bytes cleanly. */
export function validateProofFile(
  bytes: Uint8Array,
  mimeType: string,
  rawFilename: string,
): { ok: true; filename: string; mimeType: string; sha256: string } | { ok: false; message: string } {
  const normalizedMime = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ALLOWED_PROOF_MIMES.has(normalizedMime)) {
    return { ok: false, message: 'Proof file must be PNG, JPEG, WEBP, or PDF.' };
  }
  if (bytes.byteLength <= 0) {
    return { ok: false, message: 'Proof file cannot be empty.' };
  }
  if (bytes.byteLength > MAX_PROOF_BYTES) {
    return { ok: false, message: 'Proof file exceeds the 5 MB limit.' };
  }

  let magicOk = false;
  if (normalizedMime === 'image/png') {
    magicOk = bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  } else if (normalizedMime === 'image/jpeg') {
    magicOk = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  } else if (normalizedMime === 'image/webp') {
    magicOk =
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
  } else if (normalizedMime === 'application/pdf') {
    magicOk =
      bytes.length >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d;
  }

  if (!magicOk) {
    return { ok: false, message: 'Proof file contents do not match its declared file type.' };
  }

  const sha256 = createHash('sha256').update(bytes).digest('hex');
  return {
    ok: true,
    filename: sanitizeProofFilename(rawFilename),
    mimeType: normalizedMime,
    sha256,
  };
}

export interface ReviewTokenPayload {
  pid: string;
  act: 'approved' | 'rejected';
  jti: string;
  exp: number;
}

export function signManualReviewToken(payload: ReviewTokenPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyManualReviewToken(
  token: string,
  secret: string,
  nowMs = Date.now(),
): ReviewTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expected = createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const p = parsed as Record<string, unknown>;
  if (
    typeof p.pid !== 'string' ||
    (p.act !== 'approved' && p.act !== 'rejected') ||
    typeof p.jti !== 'string' ||
    !p.jti ||
    typeof p.exp !== 'number' ||
    p.exp <= nowMs
  ) {
    return null;
  }
  return { pid: p.pid, act: p.act, jti: p.jti, exp: p.exp };
}

function rowToManualPayment(row: ManualPaymentRow): ManualPaymentSubmission {
  const plan = PaidPlanSlug.safeParse(row.target_plan);
  const status = ManualPaymentStatus.safeParse(row.status);
  const emailStatus = ManualEmailStatus.safeParse(row.reviewed_email_status);
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    targetPlan: plan.success ? plan.data : 'starter',
    amountInr: row.amount_inr,
    utrReference: row.utr_reference,
    proofFilename: row.proof_filename,
    status: status.success ? status.data : 'pending',
    reviewerNote: row.reviewer_note,
    reviewedAt: row.reviewed_at,
    reviewedEmailStatus: emailStatus.success ? emailStatus.data : 'pending',
    createdAt: row.created_at,
  };
}

export async function listWorkspaceManualPayments(
  db: Db,
  workspaceId: string,
): Promise<ManualPaymentSubmission[]> {
  try {
    const res = await asLooseDb(db)
      .from('noesis_manual_payments')
      .select(
        'id, workspace_id, target_plan, amount_inr, utr_reference, proof_filename, status, reviewer_note, reviewed_at, reviewed_email_status, created_at',
      )
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(10);
    if (res.error || !Array.isArray(res.data)) return [];
    return (res.data as ManualPaymentRow[]).map(rowToManualPayment);
  } catch {
    return [];
  }
}

/** Generates a UPI `upi://pay` URI and inline SVG QR code for a paid plan. */
export async function getManualUpiQr(
  userId: string,
  workspaceId: string,
  plan: PaidPlan,
  deps?: ManualUpiDeps,
): Promise<EResult<ManualUpiQrResponse>> {
  const db = resolveDb(deps);
  const access = await requireRole(db, userId, workspaceId, 'admin');
  if (!access.ok) return access.result;

  const cfg = getManualUpiConfig();
  if (!cfg.upiId) return fail('billing_unconfigured');

  const def = getPlanDefinition(plan);
  const upiUri = buildUpiPaymentUri({
    upiId: cfg.upiId,
    payeeName: cfg.payeeName,
    amountInr: def.monthlyInr,
    planName: def.name,
  });
  const qrSvg = await generateUpiQrSvg(upiUri);

  return ok({
    plan,
    planName: def.name,
    amountInr: def.monthlyInr,
    upiId: cfg.upiId,
    payeeName: cfg.payeeName,
    upiUri,
    qrSvg,
    adminEmail: cfg.adminEmail,
  });
}

function buildAdminReviewEmailHtml(args: {
  workspaceName: string;
  workspaceId: string;
  submitterEmail: string;
  planName: string;
  amountInr: number;
  upiId: string;
  utrReference: string;
  proofFilename: string;
  approveUrl: string;
  rejectUrl: string;
}): string {
  const approveBg = lightColors.success;
  const approveFg = lightColors['success-foreground'];
  const rejectBg = lightColors.danger;
  const rejectFg = lightColors['danger-foreground'];
  const borderCol = lightColors.border;
  const mutedFg = lightColors['muted-foreground'];

  return [
    `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid ${borderCol};border-radius:8px;">`,
    `<h2 style="margin:0 0 8px 0;">New Manual UPI Payment Proof</h2>`,
    `<p style="color:${mutedFg};margin:0 0 16px 0;">Verify whether this UPI transfer arrived, then click <strong>Approve</strong> or <strong>Reject</strong>. Clicking a button updates the customer's workspace immediately and emails them the result.</p>`,
    `<table style="width:100%;border-collapse:collapse;margin-bottom:20px;">`,
    `<tr><td style="padding:6px 0;color:${mutedFg};">Workspace</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(args.workspaceName)} (<code>${escapeHtml(args.workspaceId)}</code>)</td></tr>`,
    `<tr><td style="padding:6px 0;color:${mutedFg};">Submitted by</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(args.submitterEmail)}</td></tr>`,
    `<tr><td style="padding:6px 0;color:${mutedFg};">Plan</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(args.planName)}</td></tr>`,
    `<tr><td style="padding:6px 0;color:${mutedFg};">Amount</td><td style="padding:6px 0;font-weight:600;">INR ${args.amountInr.toLocaleString('en-IN')}/mo</td></tr>`,
    `<tr><td style="padding:6px 0;color:${mutedFg};">Payee UPI ID</td><td style="padding:6px 0;"><code>${escapeHtml(args.upiId)}</code></td></tr>`,
    `<tr><td style="padding:6px 0;color:${mutedFg};">UTR / Ref ID</td><td style="padding:6px 0;font-weight:600;"><code>${escapeHtml(args.utrReference)}</code></td></tr>`,
    `<tr><td style="padding:6px 0;color:${mutedFg};">Attached proof</td><td style="padding:6px 0;">${escapeHtml(args.proofFilename)}</td></tr>`,
    `</table>`,
    `<div style="margin:24px 0;">`,
    `<a href="${escapeHtml(args.approveUrl)}" style="display:inline-block;background:${approveBg};color:${approveFg};text-decoration:none;font-weight:600;padding:12px 22px;border-radius:6px;margin-right:12px;">Approve Payment</a>`,
    `<a href="${escapeHtml(args.rejectUrl)}" style="display:inline-block;background:${rejectBg};color:${rejectFg};text-decoration:none;font-weight:600;padding:12px 22px;border-radius:6px;">Reject Payment</a>`,
    `</div>`,
    `<p style="color:${mutedFg};font-size:12px;margin-top:16px;">Single-use signed verification links valid for 7 days.</p>`,
    `</div>`,
  ].join('\n');
}

function buildEndUserConfirmationHtml(args: {
  decision: 'approved' | 'rejected';
  planName: string;
  amountInr: number;
  utrReference: string;
}): string {
  const borderCol = lightColors.border;
  const mutedFg = lightColors['muted-foreground'];
  if (args.decision === 'approved') {
    return [
      `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid ${borderCol};border-radius:8px;">`,
      `<h2 style="margin:0 0 8px 0;color:${lightColors.success};">Payment Approved — ${escapeHtml(args.planName)} Active</h2>`,
      `<p>We verified your UPI payment and upgraded your Noesis workspace.</p>`,
      `<ul>`,
      `<li><strong>Plan:</strong> ${escapeHtml(args.planName)}</li>`,
      `<li><strong>Amount:</strong> INR ${args.amountInr.toLocaleString('en-IN')}</li>`,
      `<li><strong>UTR / Reference:</strong> <code>${escapeHtml(args.utrReference)}</code></li>`,
      `<li><strong>Cycle validity:</strong> 30 days from approval</li>`,
      `</ul>`,
      `<p style="color:${mutedFg};font-size:13px;">Your new dashboard limits and features are live immediately in Billing &amp; Usage.</p>`,
      `</div>`,
    ].join('\n');
  }
  return [
    `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid ${borderCol};border-radius:8px;">`,
    `<h2 style="margin:0 0 8px 0;color:${lightColors.danger};">Payment Verification Failed</h2>`,
    `<p>We could not confirm receipt for your UPI payment proof for <strong>${escapeHtml(args.planName)}</strong>.</p>`,
    `<ul>`,
    `<li><strong>Amount expected:</strong> INR ${args.amountInr.toLocaleString('en-IN')}</li>`,
    `<li><strong>Submitted UTR / Reference:</strong> <code>${escapeHtml(args.utrReference)}</code></li>`,
    `</ul>`,
    `<p style="color:${mutedFg};font-size:13px;">No plan changes were made. Please verify the transaction in your UPI app and re-submit a clearer payment screenshot or UTR reference in Billing Settings.</p>`,
    `</div>`,
  ].join('\n');
}

/** Validates uploaded UPI proof, stores pending record, and emails admin with Approve/Reject links. */
export async function submitManualPaymentProof(
  args: {
    userId: string;
    workspaceId: string;
    plan: string;
    utrReference: string;
    proofBytes: Uint8Array;
    proofMimeType: string;
    proofFilename: string;
    origin: string;
  },
  deps?: ManualUpiDeps,
): Promise<EResult<ManualPaymentSubmission>> {
  const fields = ManualPaymentFieldsSchema.safeParse({
    workspaceId: args.workspaceId,
    plan: args.plan,
    utrReference: args.utrReference,
  });
  if (!fields.success) {
    return fail(
      'validation_failed',
      fields.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const fileCheck = validateProofFile(args.proofBytes, args.proofMimeType, args.proofFilename);
  if (!fileCheck.ok) {
    return fail('validation_failed', [{ path: 'proof', message: fileCheck.message }]);
  }

  const db = resolveDb(deps);
  const access = await requireRole(db, args.userId, fields.data.workspaceId, 'admin');
  if (!access.ok) return access.result;

  const upiCfg = getManualUpiConfig();
  if (!upiCfg.upiId) return fail('billing_unconfigured');

  const emailCfg = getEmailConfig();
  if (!emailCfg) return fail('email_unconfigured');

  const approvalSecret = getApprovalSecret();
  if (!approvalSecret) return fail('billing_unconfigured');

  const [wsRes, userRes] = await Promise.all([
    db.from('noesis_workspaces').select('name').eq('id', fields.data.workspaceId).single(),
    asLooseDb(db).auth.admin.getUserById(args.userId),
  ]);
  if (wsRes.error || !wsRes.data) return fail('not_found');

  const submitterEmail = userRes.data?.user?.email?.trim();
  if (!submitterEmail) {
    return fail('validation_failed', [{ path: 'user', message: 'Signed-in account has no verified email.' }]);
  }

  const now = deps?.now ? deps.now() : new Date();
  const paymentId = randomUUID();
  const reviewJti = randomUUID();
  const def = getPlanDefinition(fields.data.plan);
  const exp = now.getTime() + TOKEN_TTL_MS;

  const approveToken = signManualReviewToken({ pid: paymentId, act: 'approved', jti: reviewJti, exp }, approvalSecret);
  const rejectToken = signManualReviewToken({ pid: paymentId, act: 'rejected', jti: reviewJti, exp }, approvalSecret);
  const baseUrl = (deps?.origin ?? args.origin).replace(/\/+$/, '');
  const approveUrl = `${baseUrl}/api/v1/billing/manual/review?token=${encodeURIComponent(approveToken)}`;
  const rejectUrl = `${baseUrl}/api/v1/billing/manual/review?token=${encodeURIComponent(rejectToken)}`;

  const insertPayload = {
    id: paymentId,
    workspace_id: fields.data.workspaceId,
    submitted_by: args.userId,
    submitter_email: submitterEmail,
    target_plan: fields.data.plan,
    amount_inr: def.monthlyInr,
    upi_id: upiCfg.upiId,
    utr_reference: fields.data.utrReference,
    proof_filename: fileCheck.filename,
    proof_mime_type: fileCheck.mimeType,
    proof_size_bytes: args.proofBytes.byteLength,
    proof_sha256: fileCheck.sha256,
    status: 'pending',
    review_token_jti: reviewJti,
  };

  const ins = await asLooseDb(db).from('noesis_manual_payments').insert(insertPayload);
  if (ins.error) return fail('internal');

  const sendMailImpl = deps?.sendMail ?? sendSmtpMail;
  try {
    await sendMailImpl(emailCfg, {
      from: emailCfg.fromEmail,
      to: [upiCfg.adminEmail],
      subject: `[Noesis Billing] Verify UPI INR ${def.monthlyInr} - ${def.name} (${fields.data.utrReference})`,
      html: buildAdminReviewEmailHtml({
        workspaceName: wsRes.data.name,
        workspaceId: fields.data.workspaceId,
        submitterEmail,
        planName: def.name,
        amountInr: def.monthlyInr,
        upiId: upiCfg.upiId,
        utrReference: fields.data.utrReference,
        proofFilename: fileCheck.filename,
        approveUrl,
        rejectUrl,
      }),
      attachments: [
        {
          filename: fileCheck.filename,
          content: Buffer.from(args.proofBytes),
          contentType: fileCheck.mimeType,
        },
      ],
    });
  } catch {
    await asLooseDb(db).from('noesis_manual_payments').delete().eq('id', paymentId);
    return fail('email_unconfigured');
  }

  await db.from('noesis_audit_log').insert({
    workspace_id: fields.data.workspaceId,
    actor_id: args.userId,
    action: 'billing.manual_payment_submitted',
    target_type: 'manual_payment',
    target_id: paymentId,
    metadata: {
      targetPlan: fields.data.plan,
      amountInr: def.monthlyInr,
      utr: fields.data.utrReference,
    },
  });

  return ok(
    {
      id: paymentId,
      workspaceId: fields.data.workspaceId,
      targetPlan: fields.data.plan,
      amountInr: def.monthlyInr,
      utrReference: fields.data.utrReference,
      proofFilename: fileCheck.filename,
      status: 'pending',
      reviewerNote: null,
      reviewedAt: null,
      reviewedEmailStatus: 'pending',
      createdAt: now.toISOString(),
    },
    201,
  );
}

export interface ManualReviewOutcome {
  ok: boolean;
  reason: 'approved' | 'rejected' | 'already_reviewed' | 'invalid_token' | 'unconfigured' | 'not_found';
  planName?: string;
  amountInr?: number;
  utrReference?: string;
  submitterEmail?: string;
  currentStatus?: string;
  emailStatus?: 'sent' | 'skipped' | 'failed';
}

/** Verifies admin email Approve/Reject link, updates workspace atomically, and emails end user. */
export async function reviewManualPaymentByToken(
  rawToken: string,
  deps?: ManualUpiDeps,
): Promise<ManualReviewOutcome> {
  const secret = getApprovalSecret();
  if (!secret) return { ok: false, reason: 'unconfigured' };

  const nowMs = deps?.now ? deps.now().getTime() : Date.now();
  const payload = verifyManualReviewToken(rawToken, secret, nowMs);
  if (!payload) return { ok: false, reason: 'invalid_token' };

  const db = resolveDb(deps);
  const rpcRes = await asLooseDb(db).rpc('noesis_review_manual_payment', {
    p_payment_id: payload.pid,
    p_decision: payload.act,
    p_review_jti: payload.jti,
  });
  if (rpcRes.error) return { ok: false, reason: 'not_found' };

  const row = (Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data) as ReviewRpcRow | undefined;
  if (!row || row.outcome === 'not_found') return { ok: false, reason: 'not_found' };
  if (!row.applied) {
    return {
      ok: false,
      reason: row.outcome === 'already_reviewed' ? 'already_reviewed' : 'invalid_token',
      ...(row.current_status ? { currentStatus: row.current_status } : {}),
      ...(row.utr_reference ? { utrReference: row.utr_reference } : {}),
    };
  }

  const def = getPlanDefinition(row.target_plan);
  const amountInr = row.amount_inr ?? def.monthlyInr;
  const utrReference = row.utr_reference ?? '';
  const submitterEmail = row.submitter_email ?? '';

  let emailStatus: 'sent' | 'skipped' | 'failed' = 'skipped';
  const emailCfg = getEmailConfig();
  if (emailCfg && submitterEmail) {
    const sendMailImpl = deps?.sendMail ?? sendSmtpMail;
    try {
      await sendMailImpl(emailCfg, {
        from: emailCfg.fromEmail,
        to: [submitterEmail],
        subject:
          payload.act === 'approved'
            ? `[Noesis] Payment Approved - ${def.name} is now Active`
            : `[Noesis] Payment Verification Update - Action Required`,
        html: buildEndUserConfirmationHtml({
          decision: payload.act,
          planName: def.name,
          amountInr,
          utrReference,
        }),
      });
      emailStatus = 'sent';
    } catch {
      emailStatus = 'failed';
    }
  }

  await asLooseDb(db)
    .from('noesis_manual_payments')
    .update({ reviewed_email_status: emailStatus })
    .eq('id', payload.pid);

  return {
    ok: true,
    reason: payload.act,
    planName: def.name,
    amountInr,
    utrReference,
    submitterEmail,
    currentStatus: payload.act,
    emailStatus,
  };
}

