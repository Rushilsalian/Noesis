import { PreviewQueryRequest } from '@noesis/shared';
import { previewQuery } from '../../../../../lib/server/embed/query';
import { handle } from '../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: Request): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/query/preview',
    { mutating: true, schema: PreviewQueryRequest },
    ({ userId, body, requestId }) => previewQuery(userId, body, requestId),
  );
}
