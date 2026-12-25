import { handleDbHealthCheck } from '@noesis/db/health';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Daily keep-alive ping for the Supabase project (see vercel.json). */
export async function GET(request: Request): Promise<Response> {
  return handleDbHealthCheck(request);
}
