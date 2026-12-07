import { CreateReportScheduleRequest } from '@noesis/shared';
import { fail } from '../../../../../../lib/server/embed/result';
import { handle, uuidOrNull } from '../../../../../../lib/server/embed/route-helpers';
import { createReportSchedule, listReportSchedules } from '../../../../../../lib/server/reports/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(request, 'GET /api/v1/dashboards/:id/schedules', { mutating: false }, async ({ userId }) => {
    const id = uuidOrNull((await ctx.params).id);
    if (!id) return fail('validation_failed', [{ path: 'id', message: 'Invalid dashboard id' }]);
    return listReportSchedules(userId, id);
  });
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/dashboards/:id/schedules',
    { mutating: true, schema: CreateReportScheduleRequest },
    async ({ userId, body }) => {
      const id = uuidOrNull((await ctx.params).id);
      if (!id) return fail('validation_failed', [{ path: 'id', message: 'Invalid dashboard id' }]);
      return createReportSchedule(userId, id, body);
    },
  );
}

