import { handleSignOutEverywherePost } from '@noesis/auth/handlers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handleSignOutEverywherePost(request, '/sign-in');
}

