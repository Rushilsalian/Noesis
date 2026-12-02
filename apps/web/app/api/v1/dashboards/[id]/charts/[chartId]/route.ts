import { UpdateChartRequest } from '@noesis/shared';
import { deleteChart, updateChart } from '../../../../../../../lib/server/embed/dashboards';
import { fail } from '../../../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type Ctx = { params: Promise<{ id: string; chartId: string }> };
const badId = () => fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);

export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  return handle(
    request,
    'PATCH /api/v1/dashboards/:id/charts/:chartId',
    { mutating: true, schema: UpdateChartRequest },
    async ({ userId, body }) => {
      const p = await ctx.params;
      const id = uuidOrNull(p.id);
      const chartId = uuidOrNull(p.chartId);
      return id && chartId ? updateChart(userId, id, chartId, body) : badId();
    },
  );
}

export async function DELETE(request: Request, ctx: Ctx): Promise<Response> {
  return handle(request, 'DELETE /api/v1/dashboards/:id/charts/:chartId', { mutating: true }, async ({ userId }) => {
    const p = await ctx.params;
    const id = uuidOrNull(p.id);
    const chartId = uuidOrNull(p.chartId);
    return id && chartId ? deleteChart(userId, id, chartId) : badId();
  });
}
