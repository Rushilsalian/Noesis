import { MAX_PROOF_BYTES, submitPaymentProof } from '../../../../../../../lib/server/billing/upi-payments';
import { respond } from '../../../../../../../lib/server/embed/result';
import { uuidOrNull } from '../../../../../../../lib/server/embed/route-helpers';
import { jsonError, newRequestId } from '../../../../../../../lib/server/http';
import { resolveCaller } from '../../../../../../../lib/server/lineage/auth';
import { guarded } from '../../../../../../../lib/server/lineage/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const MAX_MULTIPART_BYTES = MAX_PROOF_BYTES + 1024 * 1024;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = newRequestId();
  return guarded('POST /api/v1/billing/requests/[id]/proof', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
    if (caller instanceof Response) return caller;

    const { id } = await context.params;
    const reqUuid = uuidOrNull(id);
    if (!reqUuid) {
      return jsonError(400, 'validation_failed', 'Invalid payment request ID.', requestId);
    }

    const ct = request.headers.get('content-type')?.toLowerCase() ?? '';
    if (!ct.includes('multipart/form-data')) {
      return jsonError(415, 'unsupported_media_type', 'Content-Type must be multipart/form-data.', requestId);
    }

    const contentLength = Number.parseInt(request.headers.get('content-length') ?? '0', 10);
    if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
      return jsonError(413, 'payload_too_large', 'Uploaded proof exceeds the 5 MB limit.', requestId);
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return jsonError(400, 'validation_failed', 'Malformed multipart form upload.', requestId);
    }

    const utr = typeof form.get('utr') === 'string' ? String(form.get('utr')) : '';
    const proof = form.get('proof');
    if (!(proof instanceof File)) {
      return jsonError(400, 'validation_failed', 'Payment proof file is required.', requestId, [
        { path: 'proof', message: 'Upload a JPG, PNG, or PDF payment screenshot.' },
      ]);
    }
    if (proof.size > MAX_PROOF_BYTES) {
      return jsonError(413, 'payload_too_large', 'Uploaded proof exceeds the 5 MB limit.', requestId);
    }

    const proofBytes = new Uint8Array(await proof.arrayBuffer());
    const origin =
      process.env.NEXT_PUBLIC_WEB_APP_URL?.trim() ||
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      new URL(request.url).origin;

    const result = await submitPaymentProof({
      userId: caller.userId,
      requestId: reqUuid,
      utr,
      proofBytes,
      proofMimeType: proof.type,
      proofFilename: proof.name || 'proof',
      origin,
    });

    return respond(result, requestId);
  });
}

