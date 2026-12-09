import { handleVerifyPost } from '@noesis/auth/handlers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handleVerifyPost(request, '/app');
}

