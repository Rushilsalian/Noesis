import { UpdateReportScheduleRequest } from '@noesis/shared';
import { fail } from '../../../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../../../lib/server/embed/route-helpers';
import { deleteReportSchedule, updateReportSchedule } from '../../../../../../../lib/server/reports/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string; scheduleId: string }> },
): Promise<Response> {
  return handle(
    request,
    'PATCH /api/v1/dashboards/:id/schedules/:scheduleId',
    { mutating: true, schema: UpdateReportScheduleRequest },
    async ({ userId, body }) => {
      const p = await ctx.params;
      const dashId = uuidOrNull(p.id);
      const schedId = uuidOrNull(p.scheduleId);
      if (!dashId || !schedId) return fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);
      return updateReportSchedule(userId, dashId, schedId, body);
    },
  );
}

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string; scheduleId: string }> },
): Promise<Response> {
  return handle(request, 'DELETE /api/v1/dashboards/:id/schedules/:scheduleId', { mutating: true }, async ({ userId }) => {
    const p = await ctx.params;
    const dashId = uuidOrNull(p.id);
    const schedId = uuidOrNull(p.scheduleId);
    if (!dashId || !schedId) return fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);
    return deleteReportSchedule(userId, dashId, schedId);
  });
}

