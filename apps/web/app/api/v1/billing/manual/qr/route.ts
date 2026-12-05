import { PaidPlanSlug } from '@noesis/shared';
import { getManualUpiQr } from '../../../../../../lib/server/billing/manual-upi';
import { handle, workspaceIdParam } from '../../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handle(request, 'GET /api/v1/billing/manual/qr', { mutating: false }, async ({ userId }) => {
    const workspaceId = workspaceIdParam(request);
    if (!workspaceId) {
      return { ok: false, status: 400, code: 'validation_failed', message: 'Invalid workspaceId.' };
    }
    const rawPlan = new URL(request.url).searchParams.get('plan');
    const parsedPlan = PaidPlanSlug.safeParse(rawPlan);
    if (!parsedPlan.success) {
      return { ok: false, status: 400, code: 'validation_failed', message: 'Invalid plan.' };
    }
    return getManualUpiQr(userId, workspaceId, parsedPlan.data);
  });
}

