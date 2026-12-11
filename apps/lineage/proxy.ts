import type { NextRequest } from 'next/server';
import { handleAuthProxy } from '@noesis/auth/proxy';
import { redirectToSignIn } from '@noesis/db/http';
import { isProtectedPath, needsNoindex } from './lib/server/proxy-logic';

export async function proxy(request: NextRequest) {
  const { response, user } = await handleAuthProxy(request);
  const { pathname } = request.nextUrl;

  if (!user && isProtectedPath(pathname)) {
    return redirectToSignIn(request, response, '/sign-in');
  }
  if (needsNoindex(pathname)) {
    response.headers.set('X-Robots-Tag', 'noindex');
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
