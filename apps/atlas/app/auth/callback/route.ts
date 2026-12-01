import { handleAuthCallback } from '@noesis/db/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return handleAuthCallback(request, { fallback: '/map' });
}
