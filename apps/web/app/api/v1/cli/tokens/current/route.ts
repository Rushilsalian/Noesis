import { jsonError, newRequestId } from '../../../../../../lib/server/http';
import { resolveCaller } from '../../../../../../lib/server/lineage/auth';
import { revokeCurrentToken } from '../../../../../../lib/server/lineage/devices';
import { respond } from '../../../../../../lib/server/lineage/result';
import { guarded } from '../../../../../../lib/server/lineage/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

/** CLI logout: authenticated by the nlc_ bearer, revokes exactly that token. 204 on success. */
export async function DELETE(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('DELETE /api/v1/cli/tokens/current', requestId, async () => {
    if (request.headers.get('authorization') === null) {
      return jsonError(401, 'unauthenticated', 'Bearer token required.', requestId);
    }
    const caller = await resolveCaller(request, { allowCli: true, mutating: true }, requestId);
    if (caller instanceof Response) return caller;
    if (caller.via !== 'cli' || !caller.tokenId) {
      return jsonError(401, 'unauthenticated', 'Bearer token required.', requestId);
    }
    return respond(await revokeCurrentToken(caller.userId, caller.tokenId), requestId);
  });
}
