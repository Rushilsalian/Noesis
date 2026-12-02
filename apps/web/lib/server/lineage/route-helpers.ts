import type { ZodType } from 'zod';
import { isJsonContentType, jsonError, logEvent } from '../http';

/** Content-type, JSON and Zod checks. Call only after auth. */
export async function readJson<T>(
  request: Request,
  schema: ZodType<T>,
  requestId: string,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  if (!isJsonContentType(request)) {
    return {
      ok: false,
      response: jsonError(
        415,
        'unsupported_media_type',
        'Content-Type must be application/json.',
        requestId,
      ),
    };
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: jsonError(400, 'validation_failed', 'Request body must be valid JSON.', requestId),
    };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    }));
    return {
      ok: false,
      response: jsonError(400, 'validation_failed', 'Invalid request.', requestId, details),
    };
  }
  return { ok: true, data: parsed.data };
}

export function badParam(requestId: string, what: string): Response {
  return jsonError(400, 'validation_failed', `Invalid ${what}.`, requestId);
}

/** Runs a handler body; any throw becomes a generic 500 with only the request id logged. */
export async function guarded(
  route: string,
  requestId: string,
  fn: () => Promise<Response>,
): Promise<Response> {
  try {
    return await fn();
  } catch {
    logEvent({ requestId, route, event: 'unhandled' });
    return jsonError(500, 'internal', 'Something went wrong.', requestId);
  }
}
