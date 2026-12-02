import type { NextRequest } from 'next/server';
import { redirectToSignIn } from '@noesis/db/http';
import { updateSession } from '@noesis/db/proxy';
import { NextResponse } from 'next/server';
import { isProtectedPath, needsNoindex, skipsSessionRefresh } from './lib/server/proxy-logic';

export async function proxy(request: NextRequest) {
  if (skipsSessionRefresh(request.nextUrl.pathname)) return NextResponse.next();
  const { response, user } = await updateSession(request);
  if (!user && isProtectedPath(request.nextUrl.pathname)) {
    return redirectToSignIn(request, response, '/sign-in');
  }
  if (needsNoindex(request.nextUrl.pathname)) {
    response.headers.set('X-Robots-Tag', 'noindex');
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
