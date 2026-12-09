import nodemailer from 'nodemailer';
import { getNoesisMailConfig, type NoesisMailConfig } from './config';

export interface MailAttachment {
  readonly filename: string;
  readonly content: Buffer;
  readonly contentType: string;
}

export interface SendMailInput {
  readonly to: string | readonly string[];
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly attachments?: readonly MailAttachment[];
}

export type SendMailFn = (input: SendMailInput, cfg?: NoesisMailConfig) => Promise<void>;

/**
 * Sends a transactional email via nodemailer using runtime `NOESIS_SMTP_*` settings.
 * Never logs recipient addresses, codes, tokens, or credentials.
 */
export async function sendMail(input: SendMailInput, cfgOverride?: NoesisMailConfig): Promise<void> {
  const cfg = cfgOverride ?? getNoesisMailConfig();
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });

  const recipients = typeof input.to === 'string' ? input.to : input.to.join(', ');
  await transporter.sendMail({
    from: cfg.from,
    to: recipients,
    subject: input.subject,
    html: input.html,
    text: input.text,
    ...(input.attachments?.length
      ? {
          attachments: input.attachments.map((a) => ({
            filename: a.filename,
            content: a.content,
            contentType: a.contentType,
          })),
        }
      : {}),
  });
}

