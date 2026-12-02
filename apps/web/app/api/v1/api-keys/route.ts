import { fail } from '../../../../lib/server/embed/result';
import { workspaceIdParam } from '../../../../lib/server/embed/route-helpers';
import { runApiKeyRoute } from '../../../../lib/server/api-keys/route';
import { CreateApiKeyBody, createApiKey, listApiKeys } from '../../../../lib/server/api-keys/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return runApiKeyRoute(request, { route: 'GET /api/v1/api-keys', mutating: false }, async ({ deps, ctx }) => {
    const ws = workspaceIdParam(request);
    if (!ws) return fail('validation_failed', [{ path: 'workspaceId', message: 'Invalid workspaceId' }]);
    return listApiKeys(deps, ctx, ws);
  });
}

export async function POST(request: Request): Promise<Response> {
  return runApiKeyRoute(
    request,
    { route: 'POST /api/v1/api-keys', mutating: true, schema: CreateApiKeyBody },
    async ({ deps, ctx, body }) => createApiKey(deps, ctx, body),
  );
}
