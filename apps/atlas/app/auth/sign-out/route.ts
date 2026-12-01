import { NextResponse } from 'next/server';
import { isSameOrigin } from '@noesis/db/http';
import { createServerSupabase } from '@noesis/db/server';
import { apiErrorBody } from '@noesis/shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      apiErrorBody('forbidden', 'Cross-origin request rejected.', crypto.randomUUID()),
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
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
