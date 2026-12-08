import { CreatePaymentRequestSchema } from '@noesis/shared';
import { createPaymentRequest } from '../../../../../lib/server/billing/upi-payments';
import { handle } from '../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(request: Request): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/billing/requests',
    { mutating: true, schema: CreatePaymentRequestSchema },
    ({ userId, body }) =>
      createPaymentRequest({
        userId,
        workspaceId: body.workspaceId,
        productSlug: body.productSlug,
        plan: body.plan,
        periodMonths: body.periodMonths,
      }),
  );
}

