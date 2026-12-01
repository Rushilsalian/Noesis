import { newRequestId } from '../../../../../../lib/server/http';
import { resolveCaller } from '../../../../../../lib/server/lineage/auth';
import { approveDeviceCode } from '../../../../../../lib/server/lineage/devices';
import { respond } from '../../../../../../lib/server/lineage/result';
import { guarded, readJson } from '../../../../../../lib/server/lineage/route-helpers';
import { DeviceApproveRequest } from '../../../../../../lib/server/lineage/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('POST /api/v1/cli/device/approve', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
    if (caller instanceof Response) return caller;
    const body = await readJson(request, DeviceApproveRequest, requestId);
    if (!body.ok) return body.response;
    return respond(await approveDeviceCode(caller.userId, body.data.userCode), requestId);
  });
}
