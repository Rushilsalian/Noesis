import { UpdateDatasourceRequest } from '@noesis/shared';
import { parseId, readJson, runRoute } from '../../../../../lib/server/datasources/route';
import { deleteDatasource, getDatasource, updateDatasource } from '../../../../../lib/server/datasources/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type P = { params: Promise<{ id: string }> };

export async function GET(request: Request, p: P): Promise<Response> {
  return runRoute(request, { route: 'GET /api/v1/datasources/:id', mutating: false }, async ({ deps, ctx, requestId }) => {
    const id = parseId((await p.params).id, requestId);
    if (!id.ok) return id.response;
    return getDatasource(deps, ctx, id.id);
  });
}

export async function PATCH(request: Request, p: P): Promise<Response> {
  return runRoute(request, { route: 'PATCH /api/v1/datasources/:id', mutating: true }, async ({ deps, ctx, requestId }) => {
    const id = parseId((await p.params).id, requestId);
    if (!id.ok) return id.response;
    const body = await readJson(request, UpdateDatasourceRequest, requestId);
    if (!body.ok) return body.response;
    return updateDatasource(deps, ctx, id.id, body.data);
  });
}

export async function DELETE(request: Request, p: P): Promise<Response> {
  return runRoute(request, { route: 'DELETE /api/v1/datasources/:id', mutating: true }, async ({ deps, ctx, requestId }) => {
    const id = parseId((await p.params).id, requestId);
    if (!id.ok) return id.response;
    return deleteDatasource(deps, ctx, id.id);
  });
}
