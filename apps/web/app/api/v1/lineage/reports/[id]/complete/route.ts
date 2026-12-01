import { newRequestId } from '../../../../../../../lib/server/http';
import { resolveCaller } from '../../../../../../../lib/server/lineage/auth';
import { completeReport } from '../../../../../../../lib/server/lineage/reports';
import { respond } from '../../../../../../../lib/server/lineage/result';
import { badParam, guarded } from '../../../../../../../lib/server/lineage/route-helpers';
import { UuidParam } from '../../../../../../../lib/server/lineage/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const requestId = newRequestId();
  return guarded('POST /api/v1/lineage/reports/:id/complete', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: true, mutating: true }, requestId);
    if (caller instanceof Response) return caller;
    const id = UuidParam.safeParse((await ctx.params).id);
    if (!id.success) return badParam(requestId, 'report id');
    return respond(await completeReport(caller.userId, id.data), requestId);
  });
}
