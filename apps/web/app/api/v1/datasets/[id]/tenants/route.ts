import { listDatasetTenants } from '../../../../../../lib/server/embed/datasets';
import { fail } from '../../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  return handle(request, 'GET /api/v1/datasets/:id/tenants', { mutating: false }, async ({ userId }) => {
    const id = uuidOrNull((await ctx.params).id);
    return id
      ? listDatasetTenants(userId, id)
      : fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);
  });
}
