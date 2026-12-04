import { NextResponse } from 'next/server';
import { apiErrorBody, type ApiErrorCode } from '@noesis/shared';

export function newRequestId(): string {
  return crypto.randomUUID();
}

export function jsonOk(
  body: unknown,
  requestId: string,
  cacheControl: string,
  extra: Record<string, string> = {},
): NextResponse {
  return NextResponse.json(body, {
    status: 200,
    headers: { 'Cache-Control': cacheControl, 'x-request-id': requestId, ...extra },
  });
}

export function notModified(requestId: string, cacheControl: string, etag: string): NextResponse {
  return new NextResponse(null, {
    status: 304,
    headers: { 'Cache-Control': cacheControl, ETag: etag, 'x-request-id': requestId },
  });
}

export function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
  requestId: string,
  options: { details?: { path: string; message: string }[]; retryAfterS?: number } = {},
): NextResponse {
  const headers: Record<string, string> = { 'Cache-Control': 'no-store', 'x-request-id': requestId };
  if (options.retryAfterS !== undefined) headers['Retry-After'] = String(options.retryAfterS);
  return NextResponse.json(apiErrorBody(code, message, requestId, options.details), { status, headers });
}

/** Logs only ids and codes. Never values, query strings, emails, cookies or tokens. */
export function logEvent(fields: {
  requestId: string;
  route: string;
  userId?: string;
  pgCode?: string;
  event: string;
}): void {
  console.error(JSON.stringify(fields));
}

/** True when an `If-None-Match` header (list, weak validators, `*`) matches `etag`. */
export function etagMatches(header: string | null, etag: string): boolean {
  if (!header) return false;
  const strip = (v: string): string => v.trim().replace(/^W\//, '');
  return header.split(',').some((v) => strip(v) === '*' || strip(v) === strip(etag));
}
