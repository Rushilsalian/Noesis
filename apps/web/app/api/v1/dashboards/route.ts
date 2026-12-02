import { CreateDashboardRequest } from '@noesis/shared';
import { createDashboard, listDashboards } from '../../../../lib/server/embed/dashboards';
import { fail } from '../../../../lib/server/embed/result';
import { handle, workspaceIdParam } from '../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handle(request, 'GET /api/v1/dashboards', { mutating: false }, async ({ userId }) => {
    const ws = workspaceIdParam(request);
    if (!ws) return fail('validation_failed', [{ path: 'workspaceId', message: 'Required' }]);
    return listDashboards(userId, ws);
  });
}

export async function POST(request: Request): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/dashboards',
    { mutating: true, schema: CreateDashboardRequest },
    ({ userId, body }) => createDashboard(userId, body),
  );
}
