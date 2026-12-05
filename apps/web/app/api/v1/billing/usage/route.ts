import { getWorkspaceUsageDashboard } from '../../../../../lib/server/billing/service';
import { fail } from '../../../../../lib/server/embed/result';
import { handle, workspaceIdParam } from '../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handle(request, 'GET /api/v1/billing/usage', { mutating: false }, async ({ userId }) => {
    const workspaceId = workspaceIdParam(request);
    if (!workspaceId) {
      return fail('validation_failed', [{ path: 'workspaceId', message: 'Invalid workspaceId' }]);
    }
    const rawDays = new URL(request.url).searchParams.get('days');
    const parsedDays = rawDays ? Number(rawDays) : 30;
    const days = Number.isFinite(parsedDays) && parsedDays >= 1 ? Math.min(90, Math.trunc(parsedDays)) : 30;
    return getWorkspaceUsageDashboard(userId, workspaceId, days);
  });
}

