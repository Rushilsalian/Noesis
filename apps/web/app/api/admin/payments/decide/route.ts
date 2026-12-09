import { NextResponse } from 'next/server';
import { getUserFromRequest, verifyStateChangingOrigin } from '@noesis/auth';
import { AdminDecisionRequestSchema } from '@noesis/shared';
import { decidePaymentRequest } from '../../../../../lib/server/billing/upi-payments';
import { respond } from '../../../../../lib/server/embed/result';
import { jsonError, newRequestId } from '../../../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 15;

export async function POST(request: Request): Promise<Response> {
  const requestId = newRequestId();
  if (!verifyStateChangingOrigin(request)) {
    return jsonError(403, 'forbidden', 'Cross-origin request rejected.', requestId);
  }

  const user = await getUserFromRequest(request);
  if (!user) {
    return jsonError(401, 'unauthenticated', 'Sign in required.', requestId);
  }
  if (!user.isPlatformAdmin) {
    return jsonError(403, 'forbidden', 'Platform administrator access required.', requestId);
  }

  const ct = request.headers.get('content-type')?.toLowerCase() ?? '';
  let raw: unknown;
  let isForm = false;
  if (ct.includes('application/json')) {
    try {
      raw = await request.json();
    } catch {
      return jsonError(400, 'validation_failed', 'Invalid JSON body.', requestId);
    }
  } else {
    isForm = true;
    const form = await request.formData().catch(() => null);
    if (!form) {
      return jsonError(400, 'validation_failed', 'Invalid form submission.', requestId);
    }
    const reasonVal = form.get('reason');
    const tokenVal = form.get('actionToken');
    raw = {
      requestId: form.get('requestId'),
      decision: form.get('decision'),
      ...(typeof reasonVal === 'string' && reasonVal.trim() ? { reason: reasonVal } : {}),
      ...(typeof tokenVal === 'string' && tokenVal.trim() ? { actionToken: tokenVal } : {}),
    };
  }

  const parsed = AdminDecisionRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(
      400,
      'validation_failed',
      parsed.error.issues[0]?.message ?? 'Invalid request.',
      requestId,
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_WEB_APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    new URL(request.url).origin;

  const res = await decidePaymentRequest({
    adminUserId: user.id,
    requestId: parsed.data.requestId,
    decision: parsed.data.decision,
    reason: parsed.data.reason ?? null,
    actionToken: parsed.data.actionToken ?? null,
    origin,
  });

  if (isForm && res.ok) {
    const dest = new URL('/admin/payments', new URL(request.url).origin);
    dest.searchParams.set('decided', res.body.outcome);
    if (res.body.reference) dest.searchParams.set('ref', res.body.reference);
    return NextResponse.redirect(dest, 303);
  }

  return respond(res, requestId);
}

