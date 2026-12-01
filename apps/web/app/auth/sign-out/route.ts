import { NextResponse } from 'next/server';
import { createServerSupabase } from '@noesis/db/server';
import { isSameOrigin } from '../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) {
    return new NextResponse('Forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    const supabase = await createServerSupabase();
    await supabase.auth.signOut();
  } catch {
    // Still send the user home.
  }
  const res = NextResponse.redirect(new URL('/', new URL(request.url).origin), 303);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
