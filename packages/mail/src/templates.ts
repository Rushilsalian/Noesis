import { lightColors } from '@noesis/ui/tokens';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(amountInr: number): string {
  return `INR ${amountInr.toLocaleString('en-IN')}`;
}

function wrapEmail(title: string, bodyHtml: string): string {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>',
    `<body style="margin:0;padding:32px 16px;background:${lightColors.background};color:${lightColors.foreground};font-family:system-ui,-apple-system,sans-serif;">`,
    `<div style="max-width:560px;margin:0 auto;background:${lightColors.surface};border:1px solid ${lightColors.border};border-radius:10px;padding:28px;">`,
    `<p style="margin:0 0 16px 0;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${lightColors['muted-foreground']};">Noesis</p>`,
    `<h1 style="margin:0 0 12px 0;font-size:20px;line-height:1.3;color:${lightColors.foreground};">${esc(title)}</h1>`,
    bodyHtml,
    `<p style="margin:24px 0 0 0;padding-top:16px;border-top:1px solid ${lightColors.border};font-size:12px;color:${lightColors['muted-foreground']};">Noesis — Clarity, built.</p>`,
    '</div>',
    '</body></html>',
  ].join('\n');
}

export interface RenderedEmail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export function signInCodeEmail(args: {
  readonly code: string;
  readonly signInUrl: string;
  readonly expiresMinutes: number;
}): RenderedEmail {
  const subject = `${args.code} is your Noesis sign-in code`;
  const html = wrapEmail(
    'Sign in to Noesis',
    [
      `<p style="margin:0 0 16px 0;color:${lightColors['muted-foreground']};line-height:1.5;">Enter this 6-digit code to sign in. It expires in ${args.expiresMinutes} minutes and can only be used once.</p>`,
      `<div style="margin:16px 0 20px 0;padding:16px;border-radius:8px;background:${lightColors.muted};text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:0.25em;color:${lightColors.foreground};">${esc(args.code)}</div>`,
      `<p style="margin:0 0 16px 0;"><a href="${esc(args.signInUrl)}" style="display:inline-block;background:${lightColors.primary};color:${lightColors['primary-foreground']};text-decoration:none;font-weight:600;padding:11px 20px;border-radius:6px;">Continue signing in</a></p>`,
      `<p style="margin:0;font-size:12px;color:${lightColors['muted-foreground']};">If you did not request this code, you can ignore this email.</p>`,
    ].join('\n'),
  );
  const text = [
    'Sign in to Noesis',
    '',
    `Your 6-digit sign-in code: ${args.code}`,
    `This code expires in ${args.expiresMinutes} minutes and can only be used once.`,
    '',
    `Or continue signing in: ${args.signInUrl}`,
    '',
    'If you did not request this code, you can ignore this email.',
  ].join('\n');
  return { subject, html, text };
}

export function paymentReceivedEmail(args: {
  readonly reference: string;
  readonly productName: string;
  readonly planName: string;
  readonly amountInr: number;
  readonly utr: string;
}): RenderedEmail {
  const subject = `[Noesis] Payment received (${args.reference}) — under review`;
  const html = wrapEmail(
    'Payment under review',
    [
      `<p style="margin:0 0 16px 0;color:${lightColors['muted-foreground']};line-height:1.5;">We received your UPI payment proof. Verification usually takes under 24 hours, and we will email you as soon as your plan is active.</p>`,
      `<ul style="margin:0;padding-left:18px;line-height:1.7;color:${lightColors.foreground};">`,
      `<li><strong>Reference:</strong> <code>${esc(args.reference)}</code></li>`,
      `<li><strong>Product &amp; plan:</strong> ${esc(args.productName)} — ${esc(args.planName)}</li>`,
      `<li><strong>Amount:</strong> ${esc(formatInr(args.amountInr))}</li>`,
      `<li><strong>UTR:</strong> <code>${esc(args.utr)}</code></li>`,
      `</ul>`,
    ].join('\n'),
  );
  const text = [
    'Payment under review',
    '',
    'We received your UPI payment proof. Verification usually takes under 24 hours.',
    `Reference: ${args.reference}`,
    `Product & plan: ${args.productName} — ${args.planName}`,
    `Amount: ${formatInr(args.amountInr)}`,
    `UTR: ${args.utr}`,
  ].join('\n');
  return { subject, html, text };
}

export function paymentApprovedEmail(args: {
  readonly reference: string;
  readonly productName: string;
  readonly planName: string;
  readonly amountInr: number;
  readonly utr: string;
  readonly periodEndIso: string;
  readonly billingUrl: string;
}): RenderedEmail {
  const endDate = args.periodEndIso.slice(0, 10);
  const subject = `[Noesis] Payment approved — ${args.productName} (${args.planName}) is active`;
  const html = wrapEmail(
    'Payment approved & plan active',
    [
      `<p style="margin:0 0 16px 0;color:${lightColors['muted-foreground']};line-height:1.5;">Your UPI payment has been verified and your subscription is now active.</p>`,
      `<ul style="margin:0 0 20px 0;padding-left:18px;line-height:1.7;color:${lightColors.foreground};">`,
      `<li><strong>Reference:</strong> <code>${esc(args.reference)}</code></li>`,
      `<li><strong>Product &amp; plan:</strong> ${esc(args.productName)} — ${esc(args.planName)}</li>`,
      `<li><strong>Amount paid:</strong> ${esc(formatInr(args.amountInr))}</li>`,
      `<li><strong>UTR:</strong> <code>${esc(args.utr)}</code></li>`,
      `<li><strong>Active until:</strong> ${esc(endDate)}</li>`,
      `</ul>`,
      `<p style="margin:0;"><a href="${esc(args.billingUrl)}" style="display:inline-block;background:${lightColors.primary};color:${lightColors['primary-foreground']};text-decoration:none;font-weight:600;padding:10px 18px;border-radius:6px;">View billing settings</a></p>`,
    ].join('\n'),
  );
  const text = [
    'Payment approved & plan active',
    '',
    `Reference: ${args.reference}`,
    `Product & plan: ${args.productName} — ${args.planName}`,
    `Amount paid: ${formatInr(args.amountInr)}`,
    `UTR: ${args.utr}`,
    `Active until: ${endDate}`,
    `Billing settings: ${args.billingUrl}`,
  ].join('\n');
  return { subject, html, text };
}

export function paymentRejectedEmail(args: {
  readonly reference: string;
  readonly productName: string;
  readonly planName: string;
  readonly amountInr: number;
  readonly utr: string;
  readonly reason: string;
  readonly retryUrl: string;
}): RenderedEmail {
  const subject = `[Noesis] Payment could not be verified (${args.reference})`;
  const html = wrapEmail(
    'Payment verification update',
    [
      `<p style="margin:0 0 14px 0;color:${lightColors['muted-foreground']};line-height:1.5;">We could not verify your UPI payment for <strong>${esc(args.productName)} — ${esc(args.planName)}</strong>.</p>`,
      `<p style="margin:0 0 16px 0;padding:12px 14px;border-radius:6px;background:${lightColors.muted};color:${lightColors.foreground};"><strong>Reason:</strong> ${esc(args.reason)}</p>`,
      `<ul style="margin:0 0 20px 0;padding-left:18px;line-height:1.7;color:${lightColors.foreground};">`,
      `<li><strong>Reference:</strong> <code>${esc(args.reference)}</code></li>`,
      `<li><strong>Expected amount:</strong> ${esc(formatInr(args.amountInr))}</li>`,
      `<li><strong>Submitted UTR:</strong> <code>${esc(args.utr)}</code></li>`,
      `</ul>`,
      `<p style="margin:0;"><a href="${esc(args.retryUrl)}" style="display:inline-block;background:${lightColors.primary};color:${lightColors['primary-foreground']};text-decoration:none;font-weight:600;padding:10px 18px;border-radius:6px;">Submit payment again</a></p>`,
    ].join('\n'),
  );
  const text = [
    'Payment verification update',
    '',
    `We could not verify your UPI payment for ${args.productName} — ${args.planName}.`,
    `Reason: ${args.reason}`,
    `Reference: ${args.reference}`,
    `Expected amount: ${formatInr(args.amountInr)}`,
    `Submitted UTR: ${args.utr}`,
    `Retry here: ${args.retryUrl}`,
  ].join('\n');
  return { subject, html, text };
}

export function renewalReminderEmail(args: {
  readonly productName: string;
  readonly planName: string;
  readonly amountInr: number;
  readonly periodEndIso: string;
  readonly daysRemaining: number;
  readonly renewUrl: string;
}): RenderedEmail {
  const endDate = args.periodEndIso.slice(0, 10);
  const dayLabel = args.daysRemaining === 1 ? '1 day' : `${args.daysRemaining} days`;
  const subject = `[Noesis] Renewal reminder — ${args.productName} (${args.planName}) ends in ${dayLabel}`;
  const html = wrapEmail(
    `Your plan renews in ${dayLabel}`,
    [
      `<p style="margin:0 0 16px 0;color:${lightColors['muted-foreground']};line-height:1.5;">Your <strong>${esc(args.productName)} — ${esc(args.planName)}</strong> subscription ends on <strong>${esc(endDate)}</strong>. Renew via UPI to keep your limits active without interruption.</p>`,
      `<p style="margin:0 0 18px 0;color:${lightColors.foreground};"><strong>Renewal amount:</strong> ${esc(formatInr(args.amountInr))}</p>`,
      `<p style="margin:0;"><a href="${esc(args.renewUrl)}" style="display:inline-block;background:${lightColors.primary};color:${lightColors['primary-foreground']};text-decoration:none;font-weight:600;padding:10px 18px;border-radius:6px;">Renew with UPI</a></p>`,
    ].join('\n'),
  );
  const text = [
    `Your ${args.productName} — ${args.planName} plan ends in ${dayLabel} (${endDate}).`,
    `Renewal amount: ${formatInr(args.amountInr)}`,
    `Renew with UPI: ${args.renewUrl}`,
  ].join('\n');
  return { subject, html, text };
}

export function adminPaymentApprovalEmail(args: {
  readonly reference: string;
  readonly workspaceName: string;
  readonly workspaceId: string;
  readonly customerEmail: string;
  readonly productName: string;
  readonly planName: string;
  readonly amountInr: number;
  readonly utr: string;
  readonly submittedAtIso: string;
  readonly proofSignedUrl?: string | null;
  readonly approveUrl: string;
  readonly rejectUrl: string;
}): RenderedEmail {
  const subject = `[Noesis Billing] Verify ${formatInr(args.amountInr)} — ${args.reference} (UTR ${args.utr})`;
  const html = wrapEmail(
    'UPI payment approval requested',
    [
      `<p style="margin:0 0 16px 0;color:${lightColors['muted-foreground']};line-height:1.5;">Confirm that this UPI transfer arrived, then open Approve or Reject to confirm your decision in the admin console.</p>`,
      `<table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:14px;">`,
      `<tr><td style="padding:6px 0;color:${lightColors['muted-foreground']};">Reference</td><td style="padding:6px 0;font-weight:600;"><code>${esc(args.reference)}</code></td></tr>`,
      `<tr><td style="padding:6px 0;color:${lightColors['muted-foreground']};">Workspace</td><td style="padding:6px 0;">${esc(args.workspaceName)} (<code>${esc(args.workspaceId)}</code>)</td></tr>`,
      `<tr><td style="padding:6px 0;color:${lightColors['muted-foreground']};">Customer</td><td style="padding:6px 0;">${esc(args.customerEmail)}</td></tr>`,
      `<tr><td style="padding:6px 0;color:${lightColors['muted-foreground']};">Product &amp; plan</td><td style="padding:6px 0;font-weight:600;">${esc(args.productName)} — ${esc(args.planName)}</td></tr>`,
      `<tr><td style="padding:6px 0;color:${lightColors['muted-foreground']};">Amount</td><td style="padding:6px 0;font-weight:600;">${esc(formatInr(args.amountInr))}</td></tr>`,
      `<tr><td style="padding:6px 0;color:${lightColors['muted-foreground']};">UTR</td><td style="padding:6px 0;font-weight:600;"><code>${esc(args.utr)}</code></td></tr>`,
      `<tr><td style="padding:6px 0;color:${lightColors['muted-foreground']};">Submitted at</td><td style="padding:6px 0;">${esc(args.submittedAtIso)}</td></tr>`,
      args.proofSignedUrl
        ? `<tr><td style="padding:6px 0;color:${lightColors['muted-foreground']};">Proof</td><td style="padding:6px 0;"><a href="${esc(args.proofSignedUrl)}">View uploaded proof (7-day link)</a></td></tr>`
        : '',
      `</table>`,
      `<div style="margin:20px 0 8px 0;">`,
      `<a href="${esc(args.approveUrl)}" style="display:inline-block;background:${lightColors.success};color:${lightColors['success-foreground']};text-decoration:none;font-weight:600;padding:11px 20px;border-radius:6px;margin-right:10px;">Approve</a>`,
      `<a href="${esc(args.rejectUrl)}" style="display:inline-block;background:${lightColors.danger};color:${lightColors['danger-foreground']};text-decoration:none;font-weight:600;padding:11px 20px;border-radius:6px;">Reject</a>`,
      `</div>`,
      `<p style="margin:12px 0 0 0;font-size:12px;color:${lightColors['muted-foreground']};">Links open a confirmation page (no action occurs on GET) and expire in 7 days.</p>`,
    ].join('\n'),
  );
  const text = [
    'UPI payment approval requested',
    '',
    `Reference: ${args.reference}`,
    `Workspace: ${args.workspaceName} (${args.workspaceId})`,
    `Customer: ${args.customerEmail}`,
    `Product & plan: ${args.productName} — ${args.planName}`,
    `Amount: ${formatInr(args.amountInr)}`,
    `UTR: ${args.utr}`,
    `Submitted at: ${args.submittedAtIso}`,
    ...(args.proofSignedUrl ? [`Proof (7-day link): ${args.proofSignedUrl}`] : []),
    '',
    `Approve: ${args.approveUrl}`,
    `Reject: ${args.rejectUrl}`,
  ].join('\n');
  return { subject, html, text };
}

