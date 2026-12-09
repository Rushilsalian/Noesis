import { describe, expect, it } from 'vitest';
import {
  adminPaymentApprovalEmail,
  getNoesisMailConfig,
  isNoesisMailConfigured,
  paymentApprovedEmail,
  paymentReceivedEmail,
  paymentRejectedEmail,
  renewalReminderEmail,
  signInCodeEmail,
} from './index';

describe('@noesis/mail config', () => {
  it('fails naming the missing env variable', () => {
    expect(() => getNoesisMailConfig({})).toThrow('NOESIS_SMTP_HOST');
    expect(() => getNoesisMailConfig({ NOESIS_SMTP_HOST: 'smtp.example.com' })).toThrow('NOESIS_SMTP_PORT');
    expect(() =>
      getNoesisMailConfig({
        NOESIS_SMTP_HOST: 'smtp.example.com',
        NOESIS_SMTP_PORT: '587',
        NOESIS_SMTP_USER: 'user',
        NOESIS_SMTP_PASS: 'pass',
      }),
    ).toThrow('NOESIS_SMTP_FROM');
    expect(isNoesisMailConfigured({})).toBe(false);
  });

  it('parses valid SMTP config', () => {
    const cfg = getNoesisMailConfig({
      NOESIS_SMTP_HOST: 'smtp.example.com',
      NOESIS_SMTP_PORT: '465',
      NOESIS_SMTP_USER: 'mailer',
      NOESIS_SMTP_PASS: 'secret',
      NOESIS_SMTP_FROM: 'Noesis <no-reply@example.com>',
    });
    expect(cfg).toEqual({
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      user: 'mailer',
      pass: 'secret',
      from: 'Noesis <no-reply@example.com>',
    });
    expect(
      isNoesisMailConfigured({
        NOESIS_SMTP_HOST: 'smtp.example.com',
        NOESIS_SMTP_PORT: '587',
        NOESIS_SMTP_USER: 'mailer',
        NOESIS_SMTP_PASS: 'secret',
        NOESIS_SMTP_FROM: 'Noesis <no-reply@example.com>',
      }),
    ).toBe(true);
  });
});

describe('@noesis/mail templates', () => {
  it('renders escaped HTML and plain text for all templates', () => {
    const otp = signInCodeEmail({ code: '123456', signInUrl: 'https://app.example.com/auth/verify?token=abc', expiresMinutes: 10 });
    expect(otp.subject).toContain('123456');
    expect(otp.html).toContain('123456');
    expect(otp.text).toContain('https://app.example.com/auth/verify?token=abc');

    const recv = paymentReceivedEmail({
      reference: 'NSS-123456',
      productName: 'Embed',
      planName: 'Starter',
      amountInr: 2999,
      utr: '412345678901',
    });
    expect(recv.html).toContain('NSS-123456');
    expect(recv.html).toContain('2,999');

    const app = paymentApprovedEmail({
      reference: 'NSS-123456',
      productName: 'Embed',
      planName: 'Starter',
      amountInr: 2999,
      utr: '412345678901',
      periodEndIso: '2027-01-07T00:00:00.000Z',
      billingUrl: 'https://app.example.com/app/ws/settings/billing',
    });
    expect(app.html).toContain('2027-01-07');

    const rej = paymentRejectedEmail({
      reference: 'NSS-123456',
      productName: 'Embed',
      planName: 'Starter',
      amountInr: 2999,
      utr: '412345678901',
      reason: '<script>bad</script>',
      retryUrl: 'https://app.example.com/app/ws/settings/billing',
    });
    expect(rej.html).not.toContain('<script>');
    expect(rej.html).toContain('&lt;script&gt;bad&lt;/script&gt;');

    const rem = renewalReminderEmail({
      productName: 'Atlas',
      planName: 'Atlas MMR',
      amountInr: 4999,
      periodEndIso: '2027-01-07T00:00:00.000Z',
      daysRemaining: 7,
      renewUrl: 'https://app.example.com/pricing',
    });
    expect(rem.subject).toContain('7 days');

    const adm = adminPaymentApprovalEmail({
      reference: 'NSS-123456',
      workspaceName: 'Acme <Corp>',
      workspaceId: 'ws-1',
      customerEmail: 'buyer@example.com',
      productName: 'Embed',
      planName: 'Starter',
      amountInr: 2999,
      utr: '412345678901',
      submittedAtIso: '2026-12-07T10:00:00.000Z',
      proofSignedUrl: 'https://files.example.com/proof.png',
      approveUrl: 'https://app.example.com/admin/payments/confirm?token=a',
      rejectUrl: 'https://app.example.com/admin/payments/confirm?token=r',
    });
    expect(adm.html).toContain('Acme &lt;Corp&gt;');
    expect(adm.html).toContain('Approve');
    expect(adm.html).toContain('Reject');
  });
});

