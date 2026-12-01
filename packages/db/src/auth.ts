import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
// Relative on purpose: @noesis/db does not declare a dependency on @noesis/shared.
import { safeNext } from '@noesis/shared';
import { createServerSupabase } from './server';

export { safeNext };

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
