export type SignInStatus = 'idle' | 'sending' | 'sent' | 'error';

export const GENERIC_SIGN_IN_ERROR = 'We could not sign you in. Please try again.';
export const CALLBACK_ERROR_MESSAGE = 'That link is invalid or expired. Request a new one.';

/** OTP entry is opt-in: only when the shared email template contains {{ .Token }}. */
export const OTP_CODE_ENABLED = process.env.NEXT_PUBLIC_NOESIS_OTP_CODE === '1';

export function normaliseCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}
