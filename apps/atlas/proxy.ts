import type { NextRequest } from 'next/server';
import { handleAuthProxy } from '@noesis/auth/proxy';
import { redirectToSignIn } from '@noesis/db/http';

export async function proxy(request: NextRequest) {
  const { response, user } = await handleAuthProxy(request);
  const { pathname } = request.nextUrl;

  if (!user && (pathname === '/map' || pathname.startsWith('/map/'))) {
    return redirectToSignIn(request, response, '/sign-in');
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
