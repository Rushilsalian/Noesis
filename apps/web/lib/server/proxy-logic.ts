import { NextResponse, type NextRequest } from 'next/server';

export function isProtectedPath(pathname: string): boolean {
  return pathname === '/app' || pathname.startsWith('/app/');
}

/** Builds the redirect to sign-in and carries refreshed session cookies over. */
export function redirectToSignIn(request: NextRequest, refreshed: NextResponse): NextResponse {
  const { pathname, search } = request.nextUrl;
  const url = request.nextUrl.clone();
  url.pathname = '/sign-in';
  url.search = '';
  url.searchParams.set('next', pathname + search);
  const redirect = NextResponse.redirect(url);
  for (const cookie of refreshed.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set('Cache-Control', 'no-store');
  return redirect;
}
