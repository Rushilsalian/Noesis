import { handleAuthCallback } from '@noesis/db/auth';

export async function GET(request: Request) {
  return handleAuthCallback(request, { fallback: '/map' });
}
