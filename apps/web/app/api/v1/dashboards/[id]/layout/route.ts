import { UpdateLayoutRequest } from '@noesis/shared';
import { updateLayout } from '../../../../../../lib/server/embed/dashboards';
import { fail } from '../../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: Request, ctx: Ctx): Promise<Response> {
  return handle(
    request,
    'PUT /api/v1/dashboards/:id/layout',
    { mutating: true, schema: UpdateLayoutRequest },
    async ({ userId, body }) => {
      const id = uuidOrNull((await ctx.params).id);
      return id ? updateLayout(userId, id, body) : fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);
    },
  );
}
