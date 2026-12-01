import { z } from 'zod';

export const ApiErrorCode = z.enum([
  'validation_failed',
  'unauthenticated',
  'forbidden',
  'not_found',
  'slug_taken',
  'workspace_limit',
  'unsupported_media_type',
  'authorization_pending',
  'expired_token',
  'access_denied',
  'payload_too_large',
  'invalid_graph',
  'report_limit',
  'rate_limited',
  'internal',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

export const ApiError = z.object({
  error: z.object({
    code: ApiErrorCode,
    message: z.string(),
    requestId: z.string(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

/** Builds an error body. Messages must never contain SQL, emails, tokens or stack traces. */
export function apiErrorBody(
  code: ApiErrorCode,
  message: string,
  requestId: string,
  details?: { path: string; message: string }[],
): ApiError {
  return {
    error: {
      code,
      message,
      requestId,
      ...(details ? { details } : {}),
    },
  };
}
