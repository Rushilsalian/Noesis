import { UpdateDashboardRequest } from '@noesis/shared';
import { deleteDashboard, getDashboard, updateDashboard } from '../../../../../lib/server/embed/dashboards';
import { fail } from '../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type Ctx = { params: Promise<{ id: string }> };
const badId = () => fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);

export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  return handle(request, 'GET /api/v1/dashboards/:id', { mutating: false }, async ({ userId }) => {
    const id = uuidOrNull((await ctx.params).id);
    return id ? getDashboard(userId, id) : badId();
  });
}

export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  return handle(
    request,
    'PATCH /api/v1/dashboards/:id',
    { mutating: true, schema: UpdateDashboardRequest },
    async ({ userId, body }) => {
      const id = uuidOrNull((await ctx.params).id);
      return id ? updateDashboard(userId, id, body) : badId();
    },
  );
}

export async function DELETE(request: Request, ctx: Ctx): Promise<Response> {
  return handle(request, 'DELETE /api/v1/dashboards/:id', { mutating: true }, async ({ userId }) => {
    const id = uuidOrNull((await ctx.params).id);
    return id ? deleteDashboard(userId, id) : badId();
  });
}
