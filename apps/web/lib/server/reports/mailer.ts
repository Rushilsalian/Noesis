import nodemailer from 'nodemailer';

export interface EmailDeliveryConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  fromEmail: string;
}

export interface SmtpMailPayload {
  from: string;
  to: string[];
  subject: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}

export type SendMailFn = (cfg: EmailDeliveryConfig, mail: SmtpMailPayload) => Promise<void>;

/** Reads SMTP delivery settings (`NOESIS_SMTP_*` or `SMTP_*`); returns null when absent. */
export function getEmailConfig(env: Record<string, string | undefined> = process.env): EmailDeliveryConfig | null {
  const host = (env.NOESIS_SMTP_HOST ?? env.SMTP_HOST)?.trim() ?? '';
  if (!host) return null;

  const rawPort = Number.parseInt((env.NOESIS_SMTP_PORT ?? env.SMTP_PORT)?.trim() || '587', 10);
  const port = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 587;
  const rawSecure = (env.NOESIS_SMTP_SECURE ?? env.SMTP_SECURE)?.trim().toLowerCase();
  const secure = rawSecure ? rawSecure === 'true' || rawSecure === '1' : port === 465;
  const user = (env.NOESIS_SMTP_USER ?? env.SMTP_USER)?.trim() || undefined;
  const pass = (env.NOESIS_SMTP_PASS ?? env.SMTP_PASS)?.trim() || undefined;
  const fromEmail =
    (env.NOESIS_SMTP_FROM ?? env.SMTP_FROM)?.trim() ||
    env.NOESIS_REPORTS_FROM_EMAIL?.trim() ||
    (user ? `Noesis Reports <${user}>` : 'Noesis Reports <noreply@localhost>');

  return {
    host,
    port,
    secure,
    ...(user !== undefined ? { user } : {}),
    ...(pass !== undefined ? { pass } : {}),
    fromEmail,
  };
}

export function isEmailConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return getEmailConfig(env) !== null;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface SendReportEmailArgs {
  to: readonly string[];
  dashboardName: string;
  scheduleName: string;
  tenantValue: string;
  chartSummaries: readonly { title: string; lineCount: number }[];
  pdfBuffer?: Buffer | null;
  pdfFilename?: string;
}

export async function sendSmtpMail(cfg: EmailDeliveryConfig, mail: SmtpMailPayload): Promise<void> {
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    ...(cfg.user && cfg.pass ? { auth: { user: cfg.user, pass: cfg.pass } } : {}),
  });
  await transporter.sendMail({
    from: mail.from,
    to: mail.to.join(', '),
    subject: mail.subject,
    html: mail.html,
    ...(mail.attachments ? { attachments: mail.attachments } : {}),
  });
}

/** Sends a dashboard summary email with optional PDF attachment over SMTP. */
export async function sendReportEmail(
  cfg: EmailDeliveryConfig,
  args: SendReportEmailArgs,
  sendMailImpl: SendMailFn = sendSmtpMail,
): Promise<{ ok: true } | { ok: false; errorCode: string }> {
  const rowsHtml = args.chartSummaries
    .map(
      (c) =>
        `<li><strong>${escapeHtml(c.title)}</strong>: ${c.lineCount} row(s)</li>`,
    )
    .join('');

  const html = [
    `<h2>${escapeHtml(args.dashboardName)}</h2>`,
    `<p>Scheduled report: <strong>${escapeHtml(args.scheduleName)}</strong> · Tenant: <code>${escapeHtml(args.tenantValue)}</code></p>`,
    `<ul>${rowsHtml}</ul>`,
  ].join('\n');

  const attachments =
    args.pdfBuffer && args.pdfBuffer.length > 0
      ? [
          {
            filename: args.pdfFilename ?? 'report.pdf',
            content: args.pdfBuffer,
            contentType: 'application/pdf',
          },
        ]
      : undefined;

  const payload: SmtpMailPayload = {
    from: cfg.fromEmail,
    to: [...args.to],
    subject: `[Noesis Report] ${args.dashboardName} (${args.tenantValue})`,
    html,
    ...(attachments ? { attachments } : {}),
  };

  try {
    await sendMailImpl(cfg, payload);
    return { ok: true };
  } catch {
    return { ok: false, errorCode: 'smtp_error' };
  }
}

