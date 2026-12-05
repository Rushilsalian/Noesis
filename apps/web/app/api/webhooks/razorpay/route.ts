import {
  getRazorpayWebhookSecret,
  sha256Hex,
  verifyRazorpayWebhookSignature,
} from '../../../../lib/server/billing/razorpay';
import { applyRazorpayWebhookEvent } from '../../../../lib/server/billing/service';
import { respond } from '../../../../lib/server/embed/result';
import { isJsonContentType, jsonError, logEvent, newRequestId } from '../../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const ROUTE = 'POST /api/webhooks/razorpay';
const MAX_WEBHOOK_BYTES = 262_144;

export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  try {
    const secret = getRazorpayWebhookSecret();
    if (!secret) {
      return jsonError(503, 'billing_unconfigured', 'Webhook secret is not configured.', requestId);
    }

    if (!isJsonContentType(request)) {
      return jsonError(415, 'unsupported_media_type', 'Content-Type must be application/json.', requestId);
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_WEBHOOK_BYTES) {
      return jsonError(413, 'payload_too_large', 'Webhook payload exceeds 256 KB.', requestId);
    }

    const signature = request.headers.get('x-razorpay-signature');
    if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
      logEvent({ requestId, route: ROUTE, event: 'rejected_signature' });
      return jsonError(401, 'invalid_signature', 'Invalid webhook signature.', requestId);
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return jsonError(400, 'validation_failed', 'Webhook body must be valid JSON.', requestId);
    }

    const eventId =
      request.headers.get('x-razorpay-event-id')?.trim() ||
      `sha256:${sha256Hex(rawBody)}`;

    const res = await applyRazorpayWebhookEvent({ eventId, rawBody, payload });
    if (res.ok) {
      logEvent({
        requestId,
        route: ROUTE,
        event: res.body.duplicate ? 'duplicate' : res.body.applied ? 'applied' : 'ignored',
      });
    }
    return respond(res, requestId);
  } catch {
    logEvent({ requestId, route: ROUTE, event: 'unhandled' });
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }
}
