import { CreateDatasourceRequest, Uuid } from '@noesis/shared';
import { fail } from '../../../../lib/server/embed/result';
import { runRoute } from '../../../../lib/server/datasources/route';
import { createDatasource, listDatasources } from '../../../../lib/server/datasources/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return runRoute(request, { route: 'GET /api/v1/datasources', mutating: false }, async ({ deps, ctx }) => {
    const ws = Uuid.safeParse(new URL(request.url).searchParams.get('workspaceId'));
    if (!ws.success) return fail('validation_failed', [{ path: 'workspaceId', message: 'Invalid workspaceId' }]);
    return listDatasources(deps, ctx, ws.data);
  });
}

export async function POST(request: Request): Promise<Response> {
  return runRoute(
    request,
    { route: 'POST /api/v1/datasources', mutating: true, schema: CreateDatasourceRequest },
    async ({ deps, ctx, body }) => createDatasource(deps, ctx, body),
  );
}
