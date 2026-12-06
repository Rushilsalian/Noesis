import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => null }));

import { makeFakeDb, USER, WS, type Call, type Reply } from '../embed/test-fakes';
import type { EmailDeliveryConfig, SmtpMailPayload } from '../reports/mailer';
import {
  buildUpiPaymentUri,
  generateUpiQrSvg,
  getApprovalSecret,
  getManualUpiConfig,
  getManualUpiQr,
  reviewManualPaymentByToken,
  signManualReviewToken,
  submitManualPaymentProof,
  validateProofFile,
  verifyManualReviewToken,
} from './manual-upi';
import { GET as REVIEW_GET, HEAD as REVIEW_HEAD } from '../../../app/api/v1/billing/manual/review/route';

const VALID_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const VALID_PDF = new TextEncoder().encode('%PDF-1.4\n%%EOF\n');

describe('manual UPI payment workflow', () => {
  let role: string | null;
  let workspaceName: string;
  let userEmail: string | null;
  let insertedRows: Record<string, unknown>[];
  let rpcCalls: { fn: string; params: Record<string, unknown> }[];
  let rpcResult: Record<string, unknown>;
  let fake: ReturnType<typeof makeFakeDb>;

  const replies = (c: Call): Reply => {
    switch (c.table) {
      case 'noesis_workspace_members':
        return { data: role ? { role } : null };
      case 'noesis_workspaces':
        return { data: { name: workspaceName } };
      case 'noesis_manual_payments':
        return { data: null };
      case 'noesis_review_manual_payment':
        return { data: [rpcResult] };
      default:
        return { data: null };
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    role = 'admin';
    workspaceName = 'Acme Analytics';
    userEmail = 'buyer@acme.in';
    insertedRows = [];
    rpcCalls = [];
    rpcResult = {
      applied: true,
      outcome: 'approved',
      workspace_id: WS,
      target_plan: 'growth',
      submitter_email: 'buyer@acme.in',
      utr_reference: 'UTR1234567890',
      amount_inr: 9999,
      current_status: 'approved',
    };
    fake = makeFakeDb(replies);

    // Wrap db to support .delete().eq(), auth.admin.getUserById, and capture inserts + rpc calls
    const baseFrom = fake.db.from.bind(fake.db) as unknown as (table: string) => Record<string, unknown>;
    const wrappedDb = fake.db as unknown as Record<string, unknown>;
    wrappedDb.from = (table: string) => {
      const chain = baseFrom(table);
      if (table === 'noesis_manual_payments') {
        return {
          ...chain,
          insert: (row: Record<string, unknown>) => {
            insertedRows.push(row);
            return Promise.resolve({ data: row, error: null });
          },
          update: () => ({
            eq: () => Promise.resolve({ data: null, error: null }),
          }),
          delete: () => ({
            eq: () => Promise.resolve({ data: null, error: null }),
          }),
        };
      }
      return chain;
    };
    const baseRpc = fake.db.rpc.bind(fake.db) as unknown as (
      fn: string,
      params: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: unknown }>;
    wrappedDb.rpc = (fn: string, params: Record<string, unknown>) => {
      rpcCalls.push({ fn, params });
      return baseRpc(fn, params);
    };
    wrappedDb.auth = {
      admin: {
        getUserById: vi.fn(async () => ({ data: { user: userEmail ? { email: userEmail } : null } })),
      },
    };
  });

  it('builds UPI URI and crisp SVG QR code when MANUAL_UPI_ID is configured', async () => {
    vi.stubEnv('MANUAL_UPI_ID', 'merchant@okicici');
    vi.stubEnv('MANUAL_UPI_NAME', 'Rushil Noesis');

    const cfg = getManualUpiConfig();
    expect(cfg.enabled).toBe(true);
    expect(cfg.upiId).toBe('merchant@okicici');
    expect(cfg.adminEmail).toBe('rushilsalian13@gmail.com');

    const uri = buildUpiPaymentUri({
      upiId: 'merchant@okicici',
      payeeName: 'Rushil Noesis',
      amountInr: 2999,
      planName: 'Embed Starter',
    });
    expect(uri).toContain('upi://pay?');
    expect(uri).toContain('pa=merchant%40okicici');
    expect(uri).toContain('am=2999.00');

    const svg = await generateUpiQrSvg(uri);
    expect(svg).toContain('<svg');

    const qrRes = await getManualUpiQr(USER, WS, 'starter', { db: fake.db });
    expect(qrRes.ok).toBe(true);
    if (qrRes.ok) {
      expect(qrRes.body.amountInr).toBe(2999);
      expect(qrRes.body.qrSvg).toContain('<svg');
    }
  });

  it('validates proof magic bytes and rejects spoofed or unsupported uploads', () => {
    const okPng = validateProofFile(VALID_PNG, 'image/png', '../../upi-receipt.png');
    expect(okPng.ok).toBe(true);
    if (okPng.ok) {
      expect(okPng.filename).toBe('upi-receipt.png');
      expect(okPng.sha256).toHaveLength(64);
    }

    expect(validateProofFile(VALID_PDF, 'application/pdf', 'receipt.pdf').ok).toBe(true);

    const fakePng = new TextEncoder().encode('#!/bin/sh\necho pwned');
    expect(validateProofFile(fakePng, 'image/png', 'evil.png').ok).toBe(false);
    expect(validateProofFile(VALID_PNG, 'image/svg+xml', 'xss.svg').ok).toBe(false);
  });

  it('signs and verifies approval/rejection tokens cleanly with tamper and expiry checks', () => {
    vi.stubEnv('BILLING_APPROVAL_SECRET', 'super-secret-signing-key');
    const secret = getApprovalSecret();
    expect(secret).toBeTruthy();

    const nowMs = Date.UTC(2026, 11, 5, 10, 0, 0);
    const token = signManualReviewToken(
      { pid: '11111111-1111-4111-8111-111111111111', act: 'approved', jti: 'jti-1', exp: nowMs + 60_000 },
      secret!,
    );
    expect(verifyManualReviewToken(token, secret!, nowMs)).toMatchObject({ act: 'approved', jti: 'jti-1' });
    expect(verifyManualReviewToken(`${token}x`, secret!, nowMs)).toBeNull();
    expect(verifyManualReviewToken(token, secret!, nowMs + 120_000)).toBeNull();
  });

  it('submits payment proof, attaches it, and sends Approve + Reject button email to rushilsalian13@gmail.com', async () => {
    vi.stubEnv('MANUAL_UPI_ID', 'rushil@upi');
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.stubEnv('BILLING_APPROVAL_SECRET', 'secret-123');

    const sent: { cfg: EmailDeliveryConfig; mail: SmtpMailPayload }[] = [];
    const sendMail = vi.fn(async (cfg: EmailDeliveryConfig, mail: SmtpMailPayload) => {
      sent.push({ cfg, mail });
    });

    const res = await submitManualPaymentProof(
      {
        userId: USER,
        workspaceId: WS,
        plan: 'growth',
        utrReference: 'UTR42900112233',
        proofBytes: VALID_PNG,
        proofMimeType: 'image/png',
        proofFilename: 'gpay-screenshot.png',
        origin: 'https://app.noesis.in',
      },
      { db: fake.db, sendMail, now: () => new Date('2026-12-05T10:00:00Z') },
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('pending');
    expect(insertedRows).toHaveLength(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.mail.to).toEqual(['rushilsalian13@gmail.com']);
    expect(sent[0]?.mail.html).toContain('Approve Payment');
    expect(sent[0]?.mail.html).toContain('Reject Payment');
    expect(sent[0]?.mail.html).toContain('/api/v1/billing/manual/review?token=');
    expect(sent[0]?.mail.attachments?.[0]?.filename).toBe('gpay-screenshot.png');
  });

  it('executes single-use approval or rejection link and emails confirmation to end user', async () => {
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.stubEnv('BILLING_APPROVAL_SECRET', 'secret-123');
    const secret = getApprovalSecret()!;
    const now = new Date('2026-12-05T10:00:00Z');
    const token = signManualReviewToken(
      { pid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', act: 'approved', jti: 'jti-abc', exp: now.getTime() + 60_000 },
      secret,
    );

    const endUserEmails: SmtpMailPayload[] = [];
    const out = await reviewManualPaymentByToken(token, {
      db: fake.db,
      now: () => now,
      sendMail: async (_cfg, mail) => {
        endUserEmails.push(mail);
      },
    });

    expect(out).toMatchObject({
      ok: true,
      reason: 'approved',
      planName: 'Embed Growth',
      amountInr: 9999,
      submitterEmail: 'buyer@acme.in',
      emailStatus: 'sent',
    });
    expect(rpcCalls[0]?.fn).toBe('noesis_review_manual_payment');
    expect(endUserEmails).toHaveLength(1);
    expect(endUserEmails[0]?.to).toEqual(['buyer@acme.in']);
    expect(endUserEmails[0]?.subject).toContain('Payment Approved');

    // HEAD request must not approve/mutate, invalid GET returns 400 HTML
    expect((await REVIEW_HEAD()).status).toBe(405);
    const badGet = await REVIEW_GET(new Request('https://app.noesis.in/api/v1/billing/manual/review?token=bad'));
    expect(badGet.status).toBe(400);
    expect(await badGet.text()).toContain('Invalid or Expired Verification Link');
  });
});
