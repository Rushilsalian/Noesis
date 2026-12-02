import { handleTokenRequest } from '../../../lib/token';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(request: Request): Promise<Response> {
  return handleTokenRequest(request);
}
