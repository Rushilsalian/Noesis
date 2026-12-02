import type { ApiErrorCode } from '@noesis/shared';
import { jsonError, jsonOk } from '../http';

export type Result<T> =
  | { ok: true; status: number; body: T }
  | { ok: false; status: number; code: ApiErrorCode; message: string };

export function okResult<T>(body: T, status = 200): Result<T> {
  return { ok: true, status, body };
}

export function failResult(status: number, code: ApiErrorCode, message: string): Result<never> {
  return { ok: false, status, code, message };
}

export function respond<T>(result: Result<T>, requestId: string): Response {
  if (!result.ok) return jsonError(result.status, result.code, result.message, requestId);
  if (result.status === 204) {
    return new Response(null, {
      status: 204,
      headers: { 'Cache-Control': 'no-store', 'x-request-id': requestId },
    });
  }
  return jsonOk(result.body, result.status, requestId);
}
