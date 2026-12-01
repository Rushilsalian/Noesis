import { CreateReportRequest } from '@noesis/shared';
import { newRequestId } from '../../../../../lib/server/http';
import { resolveCaller } from '../../../../../lib/server/lineage/auth';
import { createReport, listReports } from '../../../../../lib/server/lineage/reports';
import { respond } from '../../../../../lib/server/lineage/result';
import { guarded, readJson } from '../../../../../lib/server/lineage/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('POST /api/v1/lineage/reports', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: true, mutating: true }, requestId);
    if (caller instanceof Response) return caller;
    const body = await readJson(request, CreateReportRequest, requestId);
    if (!body.ok) return body.response;
    return respond(await createReport(caller.userId, body.data), requestId);
  });
}

export async function GET(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('GET /api/v1/lineage/reports', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: true, mutating: false }, requestId);
    if (caller instanceof Response) return caller;
    return respond(await listReports(caller.userId), requestId);
  });
}
