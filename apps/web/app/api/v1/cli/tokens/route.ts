import { newRequestId } from '../../../../../lib/server/http';
import { resolveCaller } from '../../../../../lib/server/lineage/auth';
import { listCliTokens } from '../../../../../lib/server/lineage/devices';
import { respond } from '../../../../../lib/server/lineage/result';
import { guarded } from '../../../../../lib/server/lineage/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('GET /api/v1/cli/tokens', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: false }, requestId);
    if (caller instanceof Response) return caller;
    return respond(await listCliTokens(caller.userId), requestId);
  });
}
