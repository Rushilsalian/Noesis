import { EMBED_ERRORS, type ApiErrorCode } from '@noesis/shared';

export interface Detail {
  path: string;
  message: string;
}

/** Service result. Structurally the same as the console's `EResult`, so either app can pass it to its `respond`. */
export type DsResult<T> =
  | { ok: true; status: number; body: T }
  | {
      ok: false;
      status: number;
      code: ApiErrorCode;
      message: string;
      details?: Detail[];
      /** Seconds for the `Retry-After` header (429 responses). */
      retryAfterS?: number;
    };

export const ok = <T>(body: T, status = 200): DsResult<T> => ({ ok: true, status, body });

const FIXED: Partial<Record<ApiErrorCode, { status: number; message: string }>> = {
  ...EMBED_ERRORS,
  not_found: { status: 404, message: 'Not found.' },
  forbidden: { status: 403, message: 'You do not have permission to do this.' },
  validation_failed: { status: 400, message: 'Invalid request.' },
  internal: { status: 500, message: 'Something went wrong.' },
  rate_limited: { status: 429, message: 'Too many requests. Try again shortly.' },
};

/** Typed failure with the fixed status and message for the code. */
export function fail(code: ApiErrorCode, details?: Detail[]): DsResult<never> {
  const f = FIXED[code] ?? { status: 500, message: 'Something went wrong.' };
  return { ok: false, status: f.status, code, message: f.message, ...(details ? { details } : {}) };
}

/** 429 with `Retry-After`. Also used when the limiter is unavailable (fail closed). */
export function rateLimited(retryAfterS: number): DsResult<never> {
  return {
    ok: false,
    status: 429,
    code: 'rate_limited',
    message: FIXED.rate_limited?.message ?? 'Too many requests.',
    retryAfterS,
  };
}
