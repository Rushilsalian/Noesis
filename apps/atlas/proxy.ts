import type { NextRequest } from 'next/server';
import { redirectToSignIn } from '@noesis/db/http';
import { updateSession } from '@noesis/db/proxy';

export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname } = request.nextUrl;

  if (!user && (pathname === '/map' || pathname.startsWith('/map/'))) {
    return redirectToSignIn(request, response, '/sign-in');
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
