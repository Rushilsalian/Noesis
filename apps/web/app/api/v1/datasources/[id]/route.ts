import { UpdateDatasourceRequest } from '@noesis/shared';
import { parseId, runRoute } from '../../../../../lib/server/datasources/route';
import { deleteDatasource, getDatasource, updateDatasource } from '../../../../../lib/server/datasources/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type P = { params: Promise<{ id: string }> };

export async function GET(request: Request, p: P): Promise<Response> {
  return runRoute(request, { route: 'GET /api/v1/datasources/:id', mutating: false }, async ({ deps, ctx }) => {
    const id = parseId((await p.params).id);
    return id.ok ? getDatasource(deps, ctx, id.id) : id.result;
  });
}

export async function PATCH(request: Request, p: P): Promise<Response> {
  return runRoute(
    request,
    { route: 'PATCH /api/v1/datasources/:id', mutating: true, schema: UpdateDatasourceRequest },
    async ({ deps, ctx, body }) => {
      const id = parseId((await p.params).id);
      return id.ok ? updateDatasource(deps, ctx, id.id, body) : id.result;
    },
  );
}

export async function DELETE(request: Request, p: P): Promise<Response> {
  return runRoute(request, { route: 'DELETE /api/v1/datasources/:id', mutating: true }, async ({ deps, ctx }) => {
    const id = parseId((await p.params).id);
    return id.ok ? deleteDatasource(deps, ctx, id.id) : id.result;
  });
}
