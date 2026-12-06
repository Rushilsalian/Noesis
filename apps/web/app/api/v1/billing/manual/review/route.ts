import { lightColors } from '@noesis/ui/tokens';
import { reviewManualPaymentByToken, type ManualReviewOutcome } from '../../../../../../lib/server/billing/manual-upi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHtml(title: string, badge: string, accent: string, bodyLines: string[]): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${esc(title)} — Noesis Billing</title>`,
    '</head>',
    `<body style="margin:0;padding:40px 16px;font-family:system-ui,-apple-system,sans-serif;background:${lightColors.background};color:${lightColors.foreground};">`,
    `<main style="max-width:540px;margin:0 auto;background:${lightColors.surface};border:1px solid ${lightColors.border};border-radius:10px;padding:28px;">`,
    `<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;background:${accent};color:${lightColors['primary-foreground']};">${esc(badge)}</span>`,
    `<h1 style="margin:14px 0 10px 0;font-size:22px;">${esc(title)}</h1>`,
    ...bodyLines.map((line) => `<p style="margin:8px 0;color:${lightColors['muted-foreground']};line-height:1.5;">${line}</p>`),
    '</main>',
    '</body></html>',
  ].join('\n');
}

function pageForOutcome(outcome: ManualReviewOutcome): { status: number; html: string } {
  if (outcome.reason === 'approved') {
    return {
      status: 200,
      html: renderHtml('Payment Approved & Plan Activated', 'Approved', lightColors.success, [
        `Workspace upgraded to <strong>${esc(outcome.planName ?? '')}</strong> (INR ${(outcome.amountInr ?? 0).toLocaleString('en-IN')}).`,
        `Verified UTR: <code>${esc(outcome.utrReference ?? '')}</code>`,
        `End-user confirmation email (<code>${esc(outcome.submitterEmail ?? '')}</code>): <strong>${esc(outcome.emailStatus ?? 'skipped')}</strong>.`,
      ]),
    };
  }
  if (outcome.reason === 'rejected') {
    return {
      status: 200,
      html: renderHtml('Payment Rejected', 'Rejected', lightColors.danger, [
        `The UPI payment submission for <strong>${esc(outcome.planName ?? '')}</strong> (UTR <code>${esc(outcome.utrReference ?? '')}</code>) was rejected.`,
        `End-user notification email (<code>${esc(outcome.submitterEmail ?? '')}</code>): <strong>${esc(outcome.emailStatus ?? 'skipped')}</strong>.`,
      ]),
    };
  }
  if (outcome.reason === 'already_reviewed') {
    return {
      status: 200,
      html: renderHtml('Payment Already Reviewed', 'Already Processed', lightColors.highlight, [
        `This verification link has already been used. Current payment status: <strong>${esc(outcome.currentStatus ?? 'processed')}</strong>.`,
        outcome.utrReference ? `UTR: <code>${esc(outcome.utrReference)}</code>` : 'No further action taken.',
      ]),
    };
  }
  if (outcome.reason === 'unconfigured') {
    return {
      status: 503,
      html: renderHtml('Verification Unavailable', 'Unconfigured', lightColors.warning, [
        'Billing approval signing secret is not configured on this server.',
      ]),
    };
  }
  return {
    status: 400,
    html: renderHtml('Invalid or Expired Verification Link', 'Invalid Link', lightColors.danger, [
      'This approval/rejection link is invalid, altered, or expired. Ask the workspace admin to re-submit payment proof if needed.',
    ]),
  };
}

export async function HEAD(): Promise<Response> {
  return new Response(null, { status: 405, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get('token')?.trim() ?? '';
  const outcome: ManualReviewOutcome = token
    ? await reviewManualPaymentByToken(token)
    : { ok: false, reason: 'invalid_token' };
  const page = pageForOutcome(outcome);
  return new Response(page.html, {
    status: page.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

