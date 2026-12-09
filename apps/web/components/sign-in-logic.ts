export type SignInStatus = 'idle' | 'sending' | 'sent' | 'error';

export const GENERIC_SIGN_IN_ERROR = 'We could not sign you in. Please try again.';
export const CALLBACK_ERROR_MESSAGE = 'That sign-in link is invalid or expired. Request a new code.';

export function normaliseCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}
