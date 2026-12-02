import { parseId, runRoute } from '../../../../../../lib/server/datasources/route';
import { testDatasource } from '../../../../../../lib/server/datasources/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

export async function POST(request: Request, p: { params: Promise<{ id: string }> }): Promise<Response> {
  return runRoute(request, { route: 'POST /api/v1/datasources/:id/test', mutating: true }, async ({ deps, ctx }) => {
    const id = parseId((await p.params).id);
    return id.ok ? testDatasource(deps, ctx, id.id) : id.result;
  });
}
