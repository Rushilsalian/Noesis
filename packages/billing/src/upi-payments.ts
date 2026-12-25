import { createHmac, randomBytes, randomInt } from 'node:crypto';
import QRCode from 'qrcode';
import { createServiceSupabase } from '@noesis/db/service';
import {
  adminPaymentApprovalEmail,
  isNoesisMailConfigured,
  paymentApprovedEmail,
  paymentReceivedEmail,
  paymentRejectedEmail,
  renewalReminderEmail,
  sendMail,
  type SendMailFn,
} from '@noesis/mail';
import {
  CreatePaymentRequestSchema,
  PaymentRequestStatus,
  UtrSchema,
  type CreatePaymentRequestResponse,
  type PaymentRequestDto,
} from '@noesis/shared';
import { lightColors } from '@noesis/ui/tokens';
import type { Db } from './db';
import {
  planDefinitionForName,
  resolveProductName,
  resolveServerPlan,
} from './plans-config';
import { fail, ok, requireRole, type EResult } from './result';

export const PROOF_BUCKET = 'noesis-payment-proofs';
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
export const REQUEST_TTL_MS = 48 * 60 * 60 * 1000;
export const ACTION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const GRACE_DAYS = 3;
export const PROOF_RETENTION_DAYS = 180;
export const ALLOWED_PROOF_MIMES = new Set(['image/jpeg', 'image/png', 'application/pdf']);

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface UpiPayeeConfig {
  readonly vpa: string;
  readonly payeeName: string;
}

export interface UpiDeps {
  readonly db?: Db;
  readonly now?: () => Date;
  readonly sendMail?: SendMailFn;
  readonly env?: Record<string, string | undefined>;
  readonly origin?: string;
}

function resolveDb(deps?: UpiDeps): Db {
  return deps?.db ?? (createServiceSupabase() as unknown as Db);
}

function resolveEnv(deps?: UpiDeps): Record<string, string | undefined> {
  return deps?.env ?? process.env;
}

function resolveNow(deps?: UpiDeps): Date {
  return deps?.now ? deps.now() : new Date();
}

export function getUpiConfig(env: Record<string, string | undefined> = process.env): UpiPayeeConfig {
  const vpa = env.NOESIS_UPI_VPA?.trim() ?? '';
  if (!vpa) {
    throw new Error('Missing required environment variable: NOESIS_UPI_VPA');
  }
  const payeeName = env.NOESIS_UPI_PAYEE_NAME?.trim() ?? '';
  if (!payeeName) {
    throw new Error('Missing required environment variable: NOESIS_UPI_PAYEE_NAME');
  }
  return { vpa, payeeName };
}

export function isUpiConfigured(env: Record<string, string | undefined> = process.env): boolean {
  try {
    getUpiConfig(env);
    return true;
  } catch {
    return false;
  }
}

export function getActionSigningKey(
  env: Record<string, string | undefined> = process.env,
): string {
  const key = env.NOESIS_ACTION_SIGNING_KEY?.trim() ?? '';
  if (!key) {
    throw new Error('Missing required environment variable: NOESIS_ACTION_SIGNING_KEY');
  }
  if (key.length < 32) {
    throw new Error('Invalid environment variable: NOESIS_ACTION_SIGNING_KEY must be at least 32 characters');
  }
  return key;
}

export function getAdminInboxEmail(
  env: Record<string, string | undefined> = process.env,
): string {
  const email = env.NOESIS_ADMIN_EMAIL?.trim() ?? '';
  if (!email) {
    throw new Error('Missing required environment variable: NOESIS_ADMIN_EMAIL');
  }
  return email;
}

export function hashActionToken(rawToken: string, signingKey: string): string {
  return createHmac('sha256', signingKey).update(`admin-action:v1:${rawToken}`, 'utf8').digest('hex');
}

export function generatePaymentReference(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += REF_ALPHABET[randomInt(0, REF_ALPHABET.length)];
  }
  return `NSS-${code}`;
}

export function buildUpiPaymentUri(args: {
  readonly vpa: string;
  readonly payeeName: string;
  readonly amountInr: number;
  readonly reference: string;
}): string {
  const params = new URLSearchParams({
    pa: args.vpa,
    pn: args.payeeName,
    am: args.amountInr.toFixed(2),
    cu: 'INR',
    tn: args.reference,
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
  const base = raw.split(/[/\\]/).pop()?.trim() || 'proof';
  const clean = base.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
  return clean || 'proof';
}

/** Validates JPG/PNG/PDF proof file size (<= 5 MB), MIME type, and file magic bytes. */
export function validateProofFile(
  bytes: Uint8Array,
  mimeType: string,
  rawFilename: string,
): { ok: true; filename: string; mimeType: string } | { ok: false; message: string } {
  const normalizedMime = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ALLOWED_PROOF_MIMES.has(normalizedMime)) {
    return { ok: false, message: 'Proof file must be JPG, PNG, or PDF.' };
  }
  if (bytes.byteLength <= 0) {
    return { ok: false, message: 'Proof file cannot be empty.' };
  }
  if (bytes.byteLength > MAX_PROOF_BYTES) {
    return { ok: false, message: 'Proof file exceeds the 5 MB limit.' };
  }

  let magicOk = false;
  if (normalizedMime === 'image/png') {
    magicOk =
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
  } else if (normalizedMime === 'image/jpeg') {
    magicOk = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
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

  return {
    ok: true,
    filename: sanitizeProofFilename(rawFilename),
    mimeType: normalizedMime,
  };
}

export interface PaymentRequestRow {
  id: string;
  reference: string;
  workspace_id: string;
  user_id: string;
  product_slug: string;
  plan: string;
  period_months: number;
  amount_inr: number | string;
  status: string;
  utr: string | null;
  proof_path: string | null;
  submitted_at: string | null;
  decided_at: string | null;
  decided_by: string | null;
  decision_reason: string | null;
  expires_at: string;
  created_at: string;
}

export function toPaymentRequestDto(row: PaymentRequestRow): PaymentRequestDto {
  const statusParsed = PaymentRequestStatus.safeParse(row.status);
  const def = planDefinitionForName(row.plan);
  return {
    id: row.id,
    reference: row.reference,
    workspaceId: row.workspace_id,
    productSlug: row.product_slug,
    plan: row.plan,
    planName: row.plan === 'test_1inr' ? 'Verification Test (₹1)' : def.name,
    periodMonths: row.period_months,
    amountInr: Number(row.amount_inr),
    status: statusParsed.success ? statusParsed.data : 'pending',
    utr: row.utr,
    submittedAt: row.submitted_at,
    decidedAt: row.decided_at,
    decisionReason: row.decision_reason,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

export async function listWorkspacePaymentRequests(
  db: Db,
  workspaceId: string,
): Promise<PaymentRequestDto[]> {
  const { data, error } = await db
    .from('noesis_payment_requests')
    .select(
      'id, reference, workspace_id, user_id, product_slug, plan, period_months, amount_inr, status, utr, proof_path, submitted_at, decided_at, decided_by, decision_reason, expires_at, created_at',
    )
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error || !data) return [];
  return (data as PaymentRequestRow[]).map(toPaymentRequestDto);
}

/** Step 4.1 & 4.2: Create a pending UPI payment request and generate QR code. */
export async function createPaymentRequest(
  input: {
    readonly userId: string;
    readonly workspaceId: string;
    readonly productSlug: string;
    readonly plan: string;
    readonly periodMonths?: number;
  },
  deps?: UpiDeps,
): Promise<EResult<CreatePaymentRequestResponse>> {
  const parsed = CreatePaymentRequestSchema.safeParse({
    workspaceId: input.workspaceId,
    productSlug: input.productSlug,
    plan: input.plan,
    periodMonths: input.periodMonths ?? 1,
  });
  if (!parsed.success) {
    return fail(
      'validation_failed',
      parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }

  const db = resolveDb(deps);
  const access = await requireRole(db, input.userId, parsed.data.workspaceId, 'admin');
  if (!access.ok) return access.result;

  const env = resolveEnv(deps);
  const serverPlan = resolveServerPlan(parsed.data.productSlug, parsed.data.plan, env);
  if (!serverPlan) {
    return fail('validation_failed', [{ path: 'plan', message: 'Selected plan is not available for UPI checkout.' }]);
  }

  if (!isUpiConfigured(env)) {
    return fail('billing_unconfigured');
  }
  const upiCfg = getUpiConfig(env);
  const now = resolveNow(deps);
  const expiresAt = new Date(now.getTime() + REQUEST_TTL_MS).toISOString();
  const amountInr = serverPlan.monthlyInr * parsed.data.periodMonths;

  let inserted: PaymentRequestRow | null = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const reference = generatePaymentReference();
    const { data, error } = await db
      .from('noesis_payment_requests')
      .insert({
        reference,
        workspace_id: parsed.data.workspaceId,
        user_id: input.userId,
        product_slug: serverPlan.productSlug,
        plan: serverPlan.plan,
        period_months: parsed.data.periodMonths,
        amount_inr: amountInr,
        status: 'pending',
        expires_at: expiresAt,
      })
      .select(
        'id, reference, workspace_id, user_id, product_slug, plan, period_months, amount_inr, status, utr, proof_path, submitted_at, decided_at, decided_by, decision_reason, expires_at, created_at',
      )
      .single();
    if (!error && data) {
      inserted = data as PaymentRequestRow;
      break;
    }
    if (error?.code !== '23505') {
      return fail('internal');
    }
  }

  if (!inserted) return fail('internal');

  const upiUri = buildUpiPaymentUri({
    vpa: upiCfg.vpa,
    payeeName: upiCfg.payeeName,
    amountInr,
    reference: inserted.reference,
  });
  const qrSvg = await generateUpiQrSvg(upiUri);

  return ok(
    {
      request: toPaymentRequestDto(inserted),
      upiUri,
      qrSvg,
      vpa: upiCfg.vpa,
      payeeName: upiCfg.payeeName,
    },
    201,
  );
}

/** Step 4.3 & 4.4: Submit 12-digit UTR + proof file, generate single-use admin tokens, send emails. */
export async function submitPaymentProof(
  input: {
    readonly userId: string;
    readonly requestId: string;
    readonly utr: string;
    readonly proofBytes: Uint8Array;
    readonly proofMimeType: string;
    readonly proofFilename: string;
    readonly origin: string;
  },
  deps?: UpiDeps,
): Promise<EResult<PaymentRequestDto>> {
  const utrParsed = UtrSchema.safeParse(input.utr);
  if (!utrParsed.success) {
    return fail('validation_failed', [{ path: 'utr', message: utrParsed.error.issues[0]?.message ?? 'Invalid UTR.' }]);
  }
  const fileCheck = validateProofFile(input.proofBytes, input.proofMimeType, input.proofFilename);
  if (!fileCheck.ok) {
    return fail('validation_failed', [{ path: 'proof', message: fileCheck.message }]);
  }

  const env = resolveEnv(deps);
  const signingKey = getActionSigningKey(env);
  const adminInbox = getAdminInboxEmail(env);
  if (!isNoesisMailConfigured(env) && !deps?.sendMail) {
    return fail('email_unconfigured');
  }

  const db = resolveDb(deps);
  const now = resolveNow(deps);
  const nowIso = now.toISOString();

  const { data: reqRaw, error: reqErr } = await db
    .from('noesis_payment_requests')
    .select(
      'id, reference, workspace_id, user_id, product_slug, plan, period_months, amount_inr, status, utr, proof_path, submitted_at, decided_at, decided_by, decision_reason, expires_at, created_at',
    )
    .eq('id', input.requestId)
    .maybeSingle();

  if (reqErr || !reqRaw) return fail('not_found');
  const reqRow = reqRaw as PaymentRequestRow;

  const access = await requireRole(db, input.userId, reqRow.workspace_id, 'admin');
  if (!access.ok) return access.result;

  if (reqRow.status !== 'pending') {
    return fail('validation_failed', [{ path: 'status', message: 'This payment request can no longer accept proof.' }]);
  }
  if (new Date(reqRow.expires_at).getTime() <= now.getTime()) {
    await db.from('noesis_payment_requests').update({ status: 'expired' }).eq('id', reqRow.id);
    return fail('validation_failed', [{ path: 'status', message: 'This payment request has expired. Start a new one.' }]);
  }

  // Reject duplicate UTRs across submitted & approved requests
  const { data: dup } = await db
    .from('noesis_payment_requests')
    .select('id')
    .eq('utr', utrParsed.data)
    .in('status', ['submitted', 'approved'])
    .limit(1)
    .maybeSingle();
  if (dup) {
    return fail('duplicate_utr', [{ path: 'utr', message: 'This UTR has already been submitted.' }]);
  }

  const proofPath = `${reqRow.workspace_id}/${reqRow.id}/${fileCheck.filename}`;
  const upload = await db.storage.from(PROOF_BUCKET).upload(proofPath, Buffer.from(input.proofBytes), {
    contentType: fileCheck.mimeType,
    upsert: true,
  });
  if (upload.error) {
    return fail('internal');
  }

  const { data: updated, error: updErr } = await db
    .from('noesis_payment_requests')
    .update({
      status: 'submitted',
      utr: utrParsed.data,
      proof_path: proofPath,
      submitted_at: nowIso,
    })
    .eq('id', reqRow.id)
    .eq('status', 'pending')
    .select(
      'id, reference, workspace_id, user_id, product_slug, plan, period_months, amount_inr, status, utr, proof_path, submitted_at, decided_at, decided_by, decision_reason, expires_at, created_at',
    )
    .maybeSingle();

  if (updErr) {
    await db.storage.from(PROOF_BUCKET).remove([proofPath]).catch(() => undefined);
    if (updErr.code === '23505') {
      return fail('duplicate_utr', [{ path: 'utr', message: 'This UTR has already been submitted.' }]);
    }
    return fail('internal');
  }
  if (!updated) {
    await db.storage.from(PROOF_BUCKET).remove([proofPath]).catch(() => undefined);
    return fail('validation_failed', [{ path: 'status', message: 'Payment request already updated.' }]);
  }

  const approveToken = randomBytes(32).toString('base64url');
  const rejectToken = randomBytes(32).toString('base64url');
  const actionExpiresAt = new Date(now.getTime() + ACTION_TTL_MS).toISOString();

  const { error: actErr } = await db.from('noesis_admin_actions').insert([
    {
      payment_request_id: reqRow.id,
      action: 'approve',
      token_hash: hashActionToken(approveToken, signingKey),
      expires_at: actionExpiresAt,
    },
    {
      payment_request_id: reqRow.id,
      action: 'reject',
      token_hash: hashActionToken(rejectToken, signingKey),
      expires_at: actionExpiresAt,
    },
  ]);
  if (actErr) return fail('internal');

  const [wsRes, userRes, signedProof] = await Promise.all([
    db.from('noesis_workspaces').select('name').eq('id', reqRow.workspace_id).maybeSingle(),
    db.from('noesis_users').select('email').eq('id', reqRow.user_id).maybeSingle(),
    db.storage.from(PROOF_BUCKET).createSignedUrl(proofPath, 7 * 24 * 3600),
  ]);

  const customerEmail = userRes.data?.email ?? '';
  const workspaceName = wsRes.data?.name ?? reqRow.workspace_id;
  const productName = resolveProductName(reqRow.product_slug);
  const dto = toPaymentRequestDto(updated as PaymentRequestRow);
  const baseOrigin = (deps?.origin ?? input.origin).replace(/\/+$/, '');
  const approveUrl = `${baseOrigin}/admin/payments/confirm?token=${encodeURIComponent(approveToken)}`;
  const rejectUrl = `${baseOrigin}/admin/payments/confirm?token=${encodeURIComponent(rejectToken)}`;

  const sendFn = deps?.sendMail ?? sendMail;
  const adminMail = adminPaymentApprovalEmail({
    reference: dto.reference,
    workspaceName,
    workspaceId: dto.workspaceId,
    customerEmail,
    productName,
    planName: dto.planName,
    amountInr: dto.amountInr,
    utr: utrParsed.data,
    submittedAtIso: nowIso,
    proofSignedUrl: signedProof.data?.signedUrl ?? null,
    approveUrl,
    rejectUrl,
  });

  await sendFn({
    to: adminInbox,
    subject: adminMail.subject,
    html: adminMail.html,
    text: adminMail.text,
    attachments: [
      {
        filename: fileCheck.filename,
        content: Buffer.from(input.proofBytes),
        contentType: fileCheck.mimeType,
      },
    ],
  });

  if (customerEmail) {
    const custMail = paymentReceivedEmail({
      reference: dto.reference,
      productName,
      planName: dto.planName,
      amountInr: dto.amountInr,
      utr: utrParsed.data,
    });
    await sendFn({
      to: customerEmail,
      subject: custMail.subject,
      html: custMail.html,
      text: custMail.text,
    }).catch(() => undefined);
  }

  return ok(dto, 200);
}

export interface AdminConfirmationContext {
  readonly valid: boolean;
  readonly reason?: 'invalid' | 'used' | 'expired';
  readonly action?: 'approve' | 'reject';
  readonly actionId?: string;
  readonly request?: PaymentRequestDto;
  readonly workspaceName?: string;
  readonly customerEmail?: string;
}

/** Read-only lookup for GET /admin/payments/confirm?token=... (never mutates state). */
export async function lookupAdminActionByToken(
  rawToken: string,
  deps?: UpiDeps,
): Promise<AdminConfirmationContext> {
  const token = rawToken.trim();
  if (token.length < 16) return { valid: false, reason: 'invalid' };
  const env = resolveEnv(deps);
  const signingKey = getActionSigningKey(env);
  const db = resolveDb(deps);
  const now = resolveNow(deps);

  const { data: act } = await db
    .from('noesis_admin_actions')
    .select('id, payment_request_id, action, expires_at, used_at')
    .eq('token_hash', hashActionToken(token, signingKey))
    .maybeSingle();

  if (!act) return { valid: false, reason: 'invalid' };
  if (act.used_at) return { valid: false, reason: 'used' };
  if (new Date(act.expires_at).getTime() <= now.getTime()) return { valid: false, reason: 'expired' };

  const { data: req } = await db
    .from('noesis_payment_requests')
    .select(
      'id, reference, workspace_id, user_id, product_slug, plan, period_months, amount_inr, status, utr, proof_path, submitted_at, decided_at, decided_by, decision_reason, expires_at, created_at',
    )
    .eq('id', act.payment_request_id)
    .maybeSingle();

  if (!req) return { valid: false, reason: 'invalid' };
  const reqRow = req as PaymentRequestRow;

  const [wsRes, userRes] = await Promise.all([
    db.from('noesis_workspaces').select('name').eq('id', reqRow.workspace_id).maybeSingle(),
    db.from('noesis_users').select('email').eq('id', reqRow.user_id).maybeSingle(),
  ]);

  return {
    valid: true,
    action: act.action as 'approve' | 'reject',
    actionId: act.id,
    request: toPaymentRequestDto(reqRow),
    workspaceName: wsRes.data?.name ?? reqRow.workspace_id,
    customerEmail: userRes.data?.email ?? '',
  };
}

/** Where a customer manages billing for a product. Lineage lives on its own app; everything else is the console. */
export function billingUrlFor(
  productSlug: string,
  workspaceSlug: string | undefined,
  consoleOrigin: string,
  env: Record<string, string | undefined> = process.env,
): string {
  if (productSlug === 'lineage') {
    const lineage = (env.NEXT_PUBLIC_LINEAGE_APP_URL?.trim() || 'https://lineage.usenoesis.dev').replace(/\/+$/, '');
    return workspaceSlug ? `${lineage}/w/${workspaceSlug}/billing` : `${lineage}/pricing`;
  }
  return workspaceSlug ? `${consoleOrigin}/app/${workspaceSlug}/settings/billing` : `${consoleOrigin}/app`;
}

function renewUrlFor(
  productSlug: string,
  workspaceSlug: string | undefined,
  siteBase: string,
  env: Record<string, string | undefined>,
): string {
  if (productSlug === 'lineage') return billingUrlFor(productSlug, workspaceSlug, siteBase, env);
  return siteBase ? `${siteBase}/app` : '/app';
}

export interface DecisionRpcRow {
  applied: boolean;
  outcome: string;
  request_id: string | null;
  reference: string | null;
  workspace_id: string | null;
  user_id: string | null;
  product_slug: string | null;
  plan: string | null;
  period_months: number | null;
  amount_inr: number | string | null;
  utr: string | null;
  period_end: string | null;
  current_status: string | null;
}

/** Step 4.5: Atomically approve or reject a submitted payment request (POST-only). */
export async function decidePaymentRequest(
  input: {
    readonly adminUserId: string;
    readonly requestId: string;
    readonly decision: 'approve' | 'reject';
    readonly reason?: string | null;
    readonly actionToken?: string | null;
    readonly origin: string;
  },
  deps?: UpiDeps,
): Promise<EResult<{ readonly outcome: string; readonly reference: string | null; readonly periodEnd: string | null }>> {
  const env = resolveEnv(deps);
  const db = resolveDb(deps);
  const trimmedReason = input.reason?.trim() ?? '';

  if (input.decision === 'reject' && !trimmedReason) {
    return fail('validation_failed', [{ path: 'reason', message: 'A rejection reason is required.' }]);
  }

  let actionId: string | null = null;
  if (input.actionToken) {
    const signingKey = getActionSigningKey(env);
    const { data: act } = await db
      .from('noesis_admin_actions')
      .select('id')
      .eq('token_hash', hashActionToken(input.actionToken.trim(), signingKey))
      .maybeSingle();
    if (!act) {
      return fail('invalid_token', [{ path: 'actionToken', message: 'Invalid admin action token.' }]);
    }
    actionId = act.id;
  }

  const rpcRes = await db.rpc('noesis_decide_payment_request', {
    p_request_id: input.requestId,
    p_admin_user_id: input.adminUserId,
    p_decision: input.decision,
    ...(trimmedReason ? { p_reason: trimmedReason } : {}),
    ...(actionId ? { p_action_id: actionId } : {}),
  });

  if (rpcRes.error) {
    return fail('internal');
  }

  const row = (Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data) as DecisionRpcRow | undefined;
  if (!row) return fail('internal');

  if (!row.applied) {
    if (row.outcome === 'forbidden') return fail('forbidden');
    if (row.outcome === 'not_found') return fail('not_found');
    if (
      row.outcome === 'invalid_token' ||
      row.outcome === 'token_used' ||
      row.outcome === 'token_expired' ||
      row.outcome === 'action_mismatch'
    ) {
      return fail('invalid_token', [{ path: 'actionToken', message: `Action link rejected (${row.outcome}).` }]);
    }
    return fail('validation_failed', [{ path: 'status', message: `Payment request already ${row.current_status ?? 'processed'}.` }]);
  }

  if (row.user_id && row.workspace_id && row.product_slug && row.plan) {
    const [userRes, wsRes] = await Promise.all([
      db.from('noesis_users').select('email').eq('id', row.user_id).maybeSingle(),
      db.from('noesis_workspaces').select('slug').eq('id', row.workspace_id).maybeSingle(),
    ]);
    const customerEmail = userRes.data?.email;
    const wsSlug = wsRes.data?.slug;
    const baseOrigin = (deps?.origin ?? input.origin).replace(/\/+$/, '');
    const billingUrl = billingUrlFor(row.product_slug, wsSlug, baseOrigin, env);
    const productName = resolveProductName(row.product_slug);
    const planName = row.plan === 'test_1inr' ? 'Verification Test (₹1)' : planDefinitionForName(row.plan).name;
    const amountInr = Number(row.amount_inr ?? 0);

    if (customerEmail && (deps?.sendMail || isNoesisMailConfigured(env))) {
      const sendFn = deps?.sendMail ?? sendMail;
      const mail =
        input.decision === 'approve'
          ? paymentApprovedEmail({
              reference: row.reference ?? '',
              productName,
              planName,
              amountInr,
              utr: row.utr ?? '',
              periodEndIso: row.period_end ?? resolveNow(deps).toISOString(),
              billingUrl,
            })
          : paymentRejectedEmail({
              reference: row.reference ?? '',
              productName,
              planName,
              amountInr,
              utr: row.utr ?? '',
              reason: trimmedReason,
              retryUrl: billingUrl,
            });
      await sendFn({
        to: customerEmail,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      }).catch(() => undefined);
    }
  }

  return ok({
    outcome: row.outcome,
    reference: row.reference,
    periodEnd: row.period_end,
  });
}

export interface AdminPaymentListItem extends PaymentRequestDto {
  readonly workspaceName: string;
  readonly customerEmail: string;
  readonly hasProof: boolean;
}

export async function listAdminPaymentRequests(deps?: UpiDeps): Promise<AdminPaymentListItem[]> {
  const db = resolveDb(deps);
  const { data: rows, error } = await db
    .from('noesis_payment_requests')
    .select(
      'id, reference, workspace_id, user_id, product_slug, plan, period_months, amount_inr, status, utr, proof_path, submitted_at, decided_at, decided_by, decision_reason, expires_at, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !rows) return [];

  const reqs = rows as PaymentRequestRow[];
  const wsIds = [...new Set(reqs.map((r) => r.workspace_id))];
  const userIds = [...new Set(reqs.map((r) => r.user_id))];

  const [wsRes, userRes] = await Promise.all([
    wsIds.length ? db.from('noesis_workspaces').select('id, name').in('id', wsIds) : Promise.resolve({ data: [] }),
    userIds.length ? db.from('noesis_users').select('id, email').in('id', userIds) : Promise.resolve({ data: [] }),
  ]);

  const wsMap = new Map((wsRes.data ?? []).map((w) => [w.id, w.name]));
  const userMap = new Map((userRes.data ?? []).map((u) => [u.id, u.email]));

  return reqs.map((r) => ({
    ...toPaymentRequestDto(r),
    workspaceName: wsMap.get(r.workspace_id) ?? r.workspace_id,
    customerEmail: userMap.get(r.user_id) ?? '',
    hasProof: Boolean(r.proof_path),
  }));
}

export async function downloadPaymentProof(
  requestId: string,
  deps?: UpiDeps,
): Promise<{ bytes: Uint8Array; contentType: string; filename: string } | null> {
  const db = resolveDb(deps);
  const { data: req } = await db
    .from('noesis_payment_requests')
    .select('proof_path')
    .eq('id', requestId)
    .maybeSingle();
  if (!req?.proof_path) return null;

  const dl = await db.storage.from(PROOF_BUCKET).download(req.proof_path);
  if (dl.error || !dl.data) return null;
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  const filename = sanitizeProofFilename(req.proof_path);
  const lower = filename.toLowerCase();
  const contentType = lower.endsWith('.pdf')
    ? 'application/pdf'
    : lower.endsWith('.png')
      ? 'image/png'
      : 'image/jpeg';
  return { bytes, contentType, filename };
}

export interface BillingHousekeepingSummary {
  readonly expiredRequests: number;
  readonly movedToGrace: number;
  readonly movedToExpired: number;
  readonly remindersSent: number;
  readonly proofsPurged: number;
}

/** Step 4.7: Daily billing housekeeping (expire requests, grace/expired lifecycle, reminders, 180d proof purge). */
export async function runBillingHousekeeping(deps?: UpiDeps): Promise<BillingHousekeepingSummary> {
  const db = resolveDb(deps);
  const env = resolveEnv(deps);
  const now = resolveNow(deps);
  const nowIso = now.toISOString();
  const graceCutoffIso = new Date(now.getTime() - GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const proofCutoffIso = new Date(now.getTime() - PROOF_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();

  // 1. Expire unpaid pending requests after 48h
  const expReqs = await db
    .from('noesis_payment_requests')
    .update({ status: 'expired' })
    .eq('status', 'pending')
    .lte('expires_at', nowIso)
    .select('id');
  const expiredRequests = expReqs.data?.length ?? 0;

  // 2. Active -> Grace when current_period_end <= now
  const graceSubs = await db
    .from('noesis_subscriptions')
    .update({ status: 'grace' })
    .eq('status', 'active')
    .not('current_period_end', 'is', null)
    .lte('current_period_end', nowIso)
    .select('id');
  const movedToGrace = graceSubs.data?.length ?? 0;

  // 3. Grace -> Expired after 3 days past current_period_end (drop workspace to free if no other active/grace sub)
  const expSubsRes = await db
    .from('noesis_subscriptions')
    .update({ status: 'expired' })
    .eq('status', 'grace')
    .not('current_period_end', 'is', null)
    .lte('current_period_end', graceCutoffIso)
    .select('id, workspace_id, product_slug, plan');
  const expiredSubs = expSubsRes.data ?? [];
  const PLAN_RANK: Record<string, number> = { free: 0, starter: 1, growth: 2, atlas: 3, all: 4 };
  for (const sub of expiredSubs) {
    // Lineage plans are not workspace plans: a lapsed Lineage subscription never touches `noesis_workspaces.plan`.
    if (sub.product_slug === 'lineage') continue;
    const { data: remaining } = await db
      .from('noesis_subscriptions')
      .select('plan, product_slug')
      .eq('workspace_id', sub.workspace_id)
      .in('status', ['active', 'grace']);
    let nextPlan = 'free';
    for (const r of remaining ?? []) {
      if (r.product_slug === 'lineage') continue;
      const candidate = typeof r.plan === 'string' ? r.plan : 'free';
      if ((PLAN_RANK[candidate] ?? 0) > (PLAN_RANK[nextPlan] ?? 0)) {
        nextPlan = candidate;
      }
    }
    const { data: wsCur } = await db
      .from('noesis_workspaces')
      .select('plan')
      .eq('id', sub.workspace_id)
      .maybeSingle();
    if (wsCur && wsCur.plan !== nextPlan) {
      await db.from('noesis_workspaces').update({ plan: nextPlan }).eq('id', sub.workspace_id);
      await db.from('noesis_audit_log').insert({
        workspace_id: sub.workspace_id,
        action: 'workspace.plan_change',
        target_type: 'subscription',
        target_id: sub.id,
        metadata: { fromPlan: wsCur.plan, toPlan: nextPlan, reason: 'subscription_expired' },
      });
    }
  }

  // 4. Renewal reminders 7 days and 1 day before period end
  let remindersSent = 0;
  if (deps?.sendMail || isNoesisMailConfigured(env)) {
    const sendFn = deps?.sendMail ?? sendMail;
    const sevenDaysIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: activeSubs } = await db
      .from('noesis_subscriptions')
      .select('id, workspace_id, product_slug, plan, current_period_end, created_by')
      .eq('status', 'active')
      .gt('current_period_end', nowIso)
      .lte('current_period_end', sevenDaysIso);

    const siteBase = (deps?.origin ?? env.NEXT_PUBLIC_WEB_APP_URL ?? '').replace(/\/+$/, '');
    for (const s of activeSubs ?? []) {
      if (!s.current_period_end || !s.created_by) continue;
      const msLeft = new Date(s.current_period_end).getTime() - now.getTime();
      const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
      const bucket = daysLeft <= 1 ? 1 : daysLeft <= 7 ? 7 : null;
      if (!bucket) continue;

      const markerTarget = `${s.id}:${bucket}d:${s.current_period_end.slice(0, 10)}`;
      const { data: priorReminders } = await db
        .from('noesis_audit_log')
        .select('id, metadata')
        .eq('workspace_id', s.workspace_id)
        .eq('action', 'billing.renewal_reminder')
        .eq('target_id', s.id)
        .limit(20);
      const alreadySent = (priorReminders ?? []).some(
        (r) => (r.metadata as Record<string, unknown> | null)?.reminderKey === markerTarget,
      );
      if (alreadySent) continue;

      const { data: u } = await db.from('noesis_users').select('email').eq('id', s.created_by).maybeSingle();
      if (!u?.email) continue;
      let lineageSlug: string | undefined;
      if (s.product_slug === 'lineage') {
        const { data: w } = await db.from('noesis_workspaces').select('slug').eq('id', s.workspace_id).maybeSingle();
        lineageSlug = w?.slug;
      }
      const planDef = planDefinitionForName(s.plan);
      const mail = renewalReminderEmail({
        productName: resolveProductName(s.product_slug),
        planName: planDef.name,
        amountInr: planDef.monthlyInr,
        periodEndIso: s.current_period_end,
        daysRemaining: bucket,
        renewUrl: renewUrlFor(s.product_slug, lineageSlug, siteBase, env),
      });
      await sendFn({ to: u.email, subject: mail.subject, html: mail.html, text: mail.text })
        .then(async () => {
          remindersSent += 1;
          await db.from('noesis_audit_log').insert({
            workspace_id: s.workspace_id,
            action: 'billing.renewal_reminder',
            target_type: 'subscription',
            target_id: s.id,
            metadata: { reminderKey: markerTarget, daysRemaining: bucket, productSlug: s.product_slug },
          });
        })
        .catch(() => undefined);
    }
  }

  // 5. Purge proof files older than 180 days
  let proofsPurged = 0;
  const { data: oldProofs } = await db
    .from('noesis_payment_requests')
    .select('id, proof_path')
    .not('proof_path', 'is', null)
    .lte('created_at', proofCutoffIso)
    .limit(200);
  if (oldProofs && oldProofs.length > 0) {
    const paths = oldProofs.map((p) => p.proof_path).filter((p): p is string => Boolean(p));
    if (paths.length > 0) {
      const rem = await db.storage.from(PROOF_BUCKET).remove(paths);
      if (!rem.error) {
        const ids = oldProofs.map((p) => p.id);
        await db.from('noesis_payment_requests').update({ proof_path: null }).in('id', ids);
        proofsPurged = paths.length;
      }
    }
  }

  return {
    expiredRequests,
    movedToGrace,
    movedToExpired: expiredSubs.length,
    remindersSent,
    proofsPurged,
  };
}

