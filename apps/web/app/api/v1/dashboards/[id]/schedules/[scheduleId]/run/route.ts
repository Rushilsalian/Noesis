import { fail } from '../../../../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../../../../lib/server/embed/route-helpers';
import { runSingleReportSchedule } from '../../../../../../../../lib/server/reports/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string; scheduleId: string }> },
): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/dashboards/:id/schedules/:scheduleId/run',
    { mutating: true },
    async ({ userId }) => {
      const p = await ctx.params;
      const dashId = uuidOrNull(p.id);
      const schedId = uuidOrNull(p.scheduleId);
      if (!dashId || !schedId) return fail('validation_failed', [{ path: 'id', message: 'Invalid id' }]);
      return runSingleReportSchedule(userId, dashId, schedId);
    },
  );
}

