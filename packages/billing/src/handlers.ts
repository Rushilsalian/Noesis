import { z } from 'zod';
import { resolveCaller } from '@noesis/lineage-server/auth';
import { jsonError, newRequestId } from '@noesis/lineage-server/http';
import { guarded, readJson } from '@noesis/lineage-server/route-helpers';
import { CreatePaymentRequestSchema } from '@noesis/shared';
import { createPaymentRequest, MAX_PROOF_BYTES, submitPaymentProof, type UpiDeps } from './upi-payments';
import { respond } from './result';

const MAX_MULTIPART_BYTES = MAX_PROOF_BYTES + 1024 * 1024;
const UuidParam = z.uuid();

export interface BillingHandlerOptions {
  /**
   * Origin used for the admin approve and reject links in the proof email. Always the console
   * (app.usenoesis.dev), where `/admin/payments` lives, whichever app mounts the routes.
   */
  readonly adminOrigin: (request: Request) => string;
  /** Test seam: UPI deps (db, mailer, env, clock). */
  readonly deps?: () => UpiDeps | undefined;
}

export interface BillingHandlers {
  /** POST /api/v1/billing/requests */
  readonly createRequest: (request: Request) => Promise<Response>;
  /** POST /api/v1/billing/requests/[id]/proof */
  readonly submitProof: (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
}

/**
 * Payment-request routes shared by the console (`apps/web`) and the Lineage app (`apps/lineage`).
 * The amount is computed server-side from the plan catalog; the strict body schema rejects any client price.
 */
export function createBillingHandlers(options: BillingHandlerOptions): BillingHandlers {
  const deps = (): UpiDeps | undefined => options.deps?.();

  return {
    createRequest(request) {
      const requestId = newRequestId();
      return guarded('POST /api/v1/billing/requests', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
        if (caller instanceof Response) return caller;
        const parsed = await readJson(request, CreatePaymentRequestSchema, requestId);
        if (!parsed.ok) return parsed.response;
        const body = parsed.data;
        const result = await createPaymentRequest(
          {
            userId: caller.userId,
            workspaceId: body.workspaceId,
            productSlug: body.productSlug,
            plan: body.plan,
            periodMonths: body.periodMonths,
          },
          deps(),
        );
        return respond(result, requestId);
      });
    },

    submitProof(request, context) {
      const requestId = newRequestId();
      return guarded('POST /api/v1/billing/requests/[id]/proof', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
        if (caller instanceof Response) return caller;

        const { id } = await context.params;
        const idParsed = UuidParam.safeParse(id);
        if (!idParsed.success) {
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
        const result = await submitPaymentProof(
          {
            userId: caller.userId,
            requestId: idParsed.data,
            utr,
            proofBytes,
            proofMimeType: proof.type,
            proofFilename: proof.name || 'proof',
            origin: options.adminOrigin(request),
          },
          deps(),
        );
        return respond(result, requestId);
      });
    },
  };
}
