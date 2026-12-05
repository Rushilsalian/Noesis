import { GenerateDashboardRequest } from '@noesis/shared';
import { generateDashboardDraft } from '../../../../../lib/server/ai/dashboard-generator';
import { handle } from '../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: Request): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/dashboards/generate',
    { mutating: true, schema: GenerateDashboardRequest },
    async ({ userId, requestId, body }) => generateDashboardDraft(userId, body, { requestId }),
  );
}

