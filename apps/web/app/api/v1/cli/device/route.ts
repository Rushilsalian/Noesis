import { DeviceStartRequest } from '@noesis/shared';
import { jsonError, newRequestId } from '../../../../../lib/server/http';
import {
  clientIp,
  hashIp,
  requestCountry,
  requestUserAgent,
  startDeviceFlow,
} from '../../../../../lib/server/lineage/devices';
import { respond } from '../../../../../lib/server/lineage/result';
import { guarded } from '../../../../../lib/server/lineage/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

/**
 * Unauthenticated by design (the CLI has no credentials yet); limited to 10 codes per IP hash
 * per hour in the database. The body is optional: { clientName?, clientVersion? }.
 */
export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('POST /api/v1/cli/device', requestId, async () => {
    const text = await request.text();
    let raw: unknown = {};
    if (text.trim() !== '') {
      try {
        raw = JSON.parse(text);
      } catch {
        return jsonError(400, 'validation_failed', 'Request body must be valid JSON.', requestId);
      }
    }
    const parsed = DeviceStartRequest.safeParse(raw);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return jsonError(400, 'validation_failed', 'Invalid request.', requestId, details);
    }
    // Throws (-> generic 500) in production when IP_HASH_SECRET is missing.
    const ipHash = hashIp(clientIp(request));
    return respond(
      await startDeviceFlow(
        {
          ipHash,
          country: requestCountry(request),
          userAgent: requestUserAgent(request),
          client: parsed.data,
        },
        new URL(request.url).origin,
      ),
      requestId,
    );
  });
}
