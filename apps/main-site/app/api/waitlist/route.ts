import { NextResponse } from 'next/server';
import { createWaitlistDbDeps } from '../../../lib/server/waitlist-db';
import { handleWaitlistPost } from '../../../lib/waitlist';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<NextResponse> {
  return handleWaitlistPost(request, createWaitlistDbDeps());
}
