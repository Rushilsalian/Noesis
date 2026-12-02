import { CreateDatasetRequest } from '@noesis/shared';
import { createDataset, listDatasets } from '../../../../lib/server/embed/datasets';
import { fail } from '../../../../lib/server/embed/result';
import { handle, workspaceIdParam } from '../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  return handle(request, 'GET /api/v1/datasets', { mutating: false }, async ({ userId }) => {
    const ws = workspaceIdParam(request);
    if (!ws) return fail('validation_failed', [{ path: 'workspaceId', message: 'Required' }]);
    return listDatasets(userId, ws);
  });
}

export async function POST(request: Request): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/datasets',
    { mutating: true, schema: CreateDatasetRequest },
    ({ userId, body }) => createDataset(userId, body),
  );
}
