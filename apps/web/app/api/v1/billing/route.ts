import { getBillingSummary } from '../../../../lib/server/billing/service';
import { fail } from '../../../../lib/server/embed/result';
import { handle, workspaceIdParam } from '../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handle(request, 'GET /api/v1/billing', { mutating: false }, async ({ userId }) => {
    const workspaceId = workspaceIdParam(request);
    if (!workspaceId) {
      return fail('validation_failed', [{ path: 'workspaceId', message: 'Invalid workspaceId' }]);
    }
    return getBillingSummary(userId, workspaceId);
  });
}

