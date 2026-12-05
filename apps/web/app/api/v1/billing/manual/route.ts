import { MAX_PROOF_BYTES, submitManualPaymentProof } from '../../../../../lib/server/billing/manual-upi';
import { respond } from '../../../../../lib/server/embed/result';
import { jsonError, newRequestId } from '../../../../../lib/server/http';
import { resolveCaller } from '../../../../../lib/server/lineage/auth';
import { guarded } from '../../../../../lib/server/lineage/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const MAX_MULTIPART_BYTES = MAX_PROOF_BYTES + 1024 * 1024;

export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  return guarded('POST /api/v1/billing/manual', requestId, async () => {
    const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
    if (caller instanceof Response) return caller;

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

    const workspaceId = typeof form.get('workspaceId') === 'string' ? String(form.get('workspaceId')) : '';
    const plan = typeof form.get('plan') === 'string' ? String(form.get('plan')) : '';
    const utrReference = typeof form.get('utrReference') === 'string' ? String(form.get('utrReference')) : '';
    const proof = form.get('proof');

    if (!(proof instanceof File)) {
      return jsonError(400, 'validation_failed', 'Payment proof file is required.', requestId, [
        { path: 'proof', message: 'Upload a PNG, JPEG, WEBP, or PDF receipt.' },
      ]);
    }

    const proofBytes = new Uint8Array(await proof.arrayBuffer());
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const origin = appUrl || new URL(request.url).origin;

    const result = await submitManualPaymentProof({
      userId: caller.userId,
      workspaceId,
      plan,
      utrReference,
      proofBytes,
      proofMimeType: proof.type,
      proofFilename: proof.name || 'payment-proof',
      origin,
    });

    return respond(result, requestId);
  });
}

