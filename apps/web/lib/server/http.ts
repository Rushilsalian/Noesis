import { NextResponse } from 'next/server';
import { apiErrorBody, type ApiErrorCode } from '@noesis/shared';

export function newRequestId(): string {
  return crypto.randomUUID();
}

function baseHeaders(requestId: string): Record<string, string> {
  return { 'Cache-Control': 'no-store', 'x-request-id': requestId };
}

export function jsonOk(body: unknown, status: number, requestId: string): NextResponse {
  return NextResponse.json(body, { status, headers: baseHeaders(requestId) });
}

export function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
  requestId: string,
  details?: { path: string; message: string }[],
): NextResponse {
  return NextResponse.json(apiErrorBody(code, message, requestId, details), {
    status,
    headers: baseHeaders(requestId),
  });
}

/** CSRF guard: if an Origin header is present it must equal the request origin. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return true;
  try {
    return origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function isJsonContentType(request: Request): boolean {
  const ct = request.headers.get('content-type');
  if (!ct) return false;
  return ct.split(';')[0]?.trim().toLowerCase() === 'application/json';
}

/** Logs only ids and codes. Never bodies, emails, cookies or tokens. */
export function logEvent(fields: {
  requestId: string;
  route: string;
  userId?: string;
  pgCode?: string;
  event: string;
}): void {
  console.error(JSON.stringify(fields));
}
