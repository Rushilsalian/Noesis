import { getUserFromRequest } from '@noesis/auth';
import { downloadPaymentProof } from '../../../../../../lib/server/billing/upi-payments';
import { uuidOrNull } from '../../../../../../lib/server/embed/route-helpers';
import { jsonError, newRequestId } from '../../../../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = newRequestId();
  const user = await getUserFromRequest(request);
  if (!user) {
    return jsonError(401, 'unauthenticated', 'Sign in required.', requestId);
  }
  if (!user.isPlatformAdmin) {
    return jsonError(403, 'forbidden', 'Platform administrator access required.', requestId);
  }

  const { id } = await context.params;
  const reqUuid = uuidOrNull(id);
  if (!reqUuid) {
    return jsonError(400, 'validation_failed', 'Invalid payment request ID.', requestId);
  }

  const proof = await downloadPaymentProof(reqUuid);
  if (!proof) {
    return jsonError(404, 'not_found', 'Payment proof not found.', requestId);
  }

  return new Response(Buffer.from(proof.bytes), {
    status: 200,
    headers: {
      'Content-Type': proof.contentType,
      'Content-Disposition': `inline; filename="${proof.filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}

