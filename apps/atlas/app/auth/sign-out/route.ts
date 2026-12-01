import { NextResponse } from 'next/server';
import { createServerSupabase } from '@noesis/db/server';
import { isSameOrigin } from '../../../components/origin';

export async function POST(request: Request) {
  if (!isSameOrigin(request.headers.get('origin'), request.url)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL('/', request.url), 303);
}
