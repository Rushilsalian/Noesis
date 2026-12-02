import { CreateDatasourceRequest, Uuid } from '@noesis/shared';
import { badParam } from '../../../../lib/server/lineage/route-helpers';
import { readJson, runRoute } from '../../../../lib/server/datasources/route';
import { createDatasource, listDatasources } from '../../../../lib/server/datasources/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return runRoute(request, { route: 'GET /api/v1/datasources', mutating: false }, async ({ deps, ctx, requestId }) => {
    const ws = Uuid.safeParse(new URL(request.url).searchParams.get('workspaceId'));
    if (!ws.success) return badParam(requestId, 'workspaceId');
    return listDatasources(deps, ctx, ws.data);
  });
}

export async function POST(request: Request): Promise<Response> {
  return runRoute(request, { route: 'POST /api/v1/datasources', mutating: true }, async ({ deps, ctx, requestId }) => {
    const body = await readJson(request, CreateDatasourceRequest, requestId);
    if (!body.ok) return body.response;
    return createDatasource(deps, ctx, body.data);
  });
}
