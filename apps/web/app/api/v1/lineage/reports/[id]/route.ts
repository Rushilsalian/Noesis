import { PatchReportRequest } from '@noesis/shared';
import { newRequestId } from '../../../../../../lib/server/http';
import { resolveCaller } from '../../../../../../lib/server/lineage/auth';
import { deleteReport, patchReport } from '../../../../../../lib/server/lineage/reports';
import { respond } from '../../../../../../lib/server/lineage/result';
import { badParam, guarded, readJson } from '../../../../../../lib/server/lineage/route-helpers';
import { UuidParam } from '../../../../../../lib/server/lineage/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx): Promise<Response> {
  const requestId = newRequestId();
  return guarded('PATCH /api/v1/lineage/reports/:id', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
    if (caller instanceof Response) return caller;
    const id = UuidParam.safeParse((await ctx.params).id);
    if (!id.success) return badParam(requestId, 'report id');
    const body = await readJson(request, PatchReportRequest, requestId);
    if (!body.ok) return body.response;
    return respond(await patchReport(caller.userId, id.data, body.data), requestId);
  });
}

export async function DELETE(request: Request, ctx: Ctx): Promise<Response> {
  const requestId = newRequestId();
  return guarded('DELETE /api/v1/lineage/reports/:id', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
    if (caller instanceof Response) return caller;
    const id = UuidParam.safeParse((await ctx.params).id);
    if (!id.success) return badParam(requestId, 'report id');
    return respond(await deleteReport(caller.userId, id.data), requestId);
  });
}
