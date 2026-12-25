import { apiErrorBody, type ApiErrorCode } from '@noesis/shared';

export function newRequestId(): string {
  return crypto.randomUUID();
}

function baseHeaders(requestId: string): Record<string, string> {
  return { 'Cache-Control': 'no-store', 'x-request-id': requestId };
}

export function jsonOk(body: unknown, status: number, requestId: string): Response {
  return Response.json(body, { status, headers: baseHeaders(requestId) });
}

export function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
  requestId: string,
  details?: { path: string; message: string }[],
): Response {
  return Response.json(apiErrorBody(code, message, requestId, details), {
    status,
    headers: baseHeaders(requestId),
  });
}

export function isJsonContentType(request: Request): boolean {
  const ct = request.headers.get('content-type');
  if (!ct) return false;
  return ct.split(';')[0]?.trim().toLowerCase() === 'application/json';
}

/** Logs only ids and codes as one JSON line. Never bodies, emails, cookies or tokens. */
export function logEvent(fields: {
  requestId: string;
  route: string;
  userId?: string;
  pgCode?: string;
  event: string;
}): void {
  console.error(JSON.stringify({ level: 'info', service: 'noesis-lineage-server', ...fields }));
}
