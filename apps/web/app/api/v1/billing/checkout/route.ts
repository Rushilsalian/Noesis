import { CheckoutRequest } from '@noesis/shared';
import { createBillingCheckout } from '../../../../../lib/server/billing/service';
import { handle } from '../../../../../lib/server/embed/route-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export async function POST(request: Request): Promise<Response> {
  return handle(
    request,
    'POST /api/v1/billing/checkout',
    { mutating: true, schema: CheckoutRequest },
    async ({ userId, body }) => createBillingCheckout(userId, body),
  );
}

