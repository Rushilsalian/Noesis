import { newRequestId } from '../../../../../../lib/server/http';
import { resolveCaller } from '../../../../../../lib/server/lineage/auth';
import { revokeCliToken } from '../../../../../../lib/server/lineage/devices';
import { respond } from '../../../../../../lib/server/lineage/result';
import { badParam, guarded } from '../../../../../../lib/server/lineage/route-helpers';
import { UuidParam } from '../../../../../../lib/server/lineage/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = newRequestId();
  return guarded('DELETE /api/v1/cli/tokens/:id', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
    if (caller instanceof Response) return caller;
    const id = UuidParam.safeParse((await ctx.params).id);
    if (!id.success) return badParam(requestId, 'token id');
    return respond(await revokeCliToken(caller.userId, id.data), requestId);
  });
}
