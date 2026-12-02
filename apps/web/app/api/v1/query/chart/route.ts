import { ChartQueryRequest } from '@noesis/shared';
import { chartQuery } from '../../../../../lib/server/embed/query';
import { handle } from '../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: Request): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/query/chart',
    { mutating: true, schema: ChartQueryRequest },
    ({ userId, body, requestId }) => chartQuery(userId, body, requestId),
  );
}
