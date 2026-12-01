import { newRequestId } from '../../../../../../lib/server/http';
import { exchangeDeviceCode } from '../../../../../../lib/server/lineage/devices';
import { respond } from '../../../../../../lib/server/lineage/result';
import { guarded, readJson } from '../../../../../../lib/server/lineage/route-helpers';
import { DeviceTokenRequest } from '../../../../../../lib/server/lineage/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

/** Authenticated by possession of the device code (only its SHA-256 is stored). */
export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('POST /api/v1/cli/device/token', requestId, async () => {
    const body = await readJson(request, DeviceTokenRequest, requestId);
    if (!body.ok) return body.response;
    return respond(await exchangeDeviceCode(body.data.deviceCode), requestId);
  });
}
