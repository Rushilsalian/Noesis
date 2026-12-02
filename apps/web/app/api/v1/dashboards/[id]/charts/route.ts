import { CreateChartRequest } from '@noesis/shared';
import { addChart } from '../../../../../../lib/server/embed/dashboards';
import { fail } from '../../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/dashboards/:id/charts',
    { mutating: true, schema: CreateChartRequest },
    async ({ userId, body }) => {
      const id = uuidOrNull((await ctx.params).id);
      return id ? addChart(userId, id, body) : fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);
    },
  );
}
