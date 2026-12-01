import { newRequestId } from '../../../../../lib/server/http';
import { clientIpHash, startDeviceFlow } from '../../../../../lib/server/lineage/devices';
import { respond } from '../../../../../lib/server/lineage/result';
import { guarded } from '../../../../../lib/server/lineage/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

/** Unauthenticated by design (the CLI has no credentials yet); rate-limited per IP hash. */
export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('POST /api/v1/cli/device', requestId, async () => {
    const origin = new URL(request.url).origin;
    return respond(await startDeviceFlow(clientIpHash(request), origin), requestId);
  });
}
