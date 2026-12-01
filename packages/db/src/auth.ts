import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createServerSupabase } from './server';

const CONTROL_OR_SPACE = /[\u0000- \u007f-\u009f]/;

/**
 * Open-redirect guard. Accepts only same-origin absolute paths: starts with a
 * single '/', not '//' or '/\', no control chars/whitespace/backslashes, and
 * the percent-decoded form must satisfy the same rules.
 */
export function safeNext(next: string | null | undefined, fallback: string): string {
  if (typeof next !== 'string' || next.length === 0) return fallback;
  if (!next.startsWith('/')) return fallback;
  if (next.startsWith('//') || next.startsWith('/\\')) return fallback;
  if (CONTROL_OR_SPACE.test(next) || next.includes('\\')) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return fallback;
  }
  if (
    decoded.startsWith('//') ||
    decoded.startsWith('/\\') ||
    decoded.includes('\\') ||
    CONTROL_OR_SPACE.test(decoded)
  ) {
    return fallback;
  }
  return next;
}

const OTP_TYPES: readonly string[] = [
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
];

function isOtpType(value: string | null): value is EmailOtpType {
  return value !== null && OTP_TYPES.includes(value);
}

/**
 * GET /auth/callback handler. Supports PKCE (?code=) and email OTP
 * (?token_hash=&type=). Failure redirects to /sign-in?error=callback.
 * Never logs emails, codes or tokens.
 */
export async function handleAuthCallback(
  request: Request,
  options: { fallback: string },
): Promise<NextResponse> {
  const url = new URL(request.url);
  const origin = url.origin;
  const target = safeNext(url.searchParams.get('next'), options.fallback);
  const failure = () => NextResponse.redirect(new URL('/sign-in?error=callback', origin), 303);

  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type');

  try {
    const supabase = await createServerSupabase();
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return failure();
    } else if (tokenHash && isOtpType(type)) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (error) return failure();
    } else {
      return failure();
    }
  } catch {
    return failure();
  }
  return NextResponse.redirect(new URL(target, origin), 303);
}
