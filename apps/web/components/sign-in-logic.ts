export type SignInStatus = 'idle' | 'sending' | 'sent' | 'error';

export const GENERIC_SIGN_IN_ERROR = 'We could not sign you in. Please try again.';
export const CALLBACK_ERROR_MESSAGE = 'That link is invalid or expired. Request a new one.';

/** Pass-through: the server validates `next` via safeNext. Defaults to /app. */
export function resolveNext(next: string | null | undefined): string {
  return next && next.length > 0 ? next : '/app';
}

export function buildRedirectUrl(origin: string, next: string): string {
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export function isPlausibleEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function normaliseCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

/** Client-side navigation after code verification: same-origin paths only. */
export function safeClientTarget(next: string): string {
  return next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/app';
}
