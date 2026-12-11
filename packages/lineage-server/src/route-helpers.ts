import type { ZodType } from 'zod';
import { isJsonContentType, jsonError, logEvent } from './http';

/** Every JSON body on these routes is a few hundred bytes; this only stops an unbounded read. */
export const MAX_JSON_BODY_BYTES = 256 * 1024;

/** Reads the body as text, stopping (and cancelling the stream) once it passes `MAX_JSON_BODY_BYTES`. */
async function readCappedText(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_JSON_BODY_BYTES) {
    await request.body?.cancel().catch(() => undefined);
    return null;
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_JSON_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

type JsonResult<T> = { ok: true; data: T } | { ok: false; response: Response };

function tooLarge(requestId: string): { ok: false; response: Response } {
  return {
    ok: false,
    response: jsonError(413, 'payload_too_large', 'Request body is too large.', requestId),
  };
}

function parseJsonText<T>(text: string, schema: ZodType<T>, requestId: string): JsonResult<T> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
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

const unsupportedMedia = (requestId: string): { ok: false; response: Response } => ({
  ok: false,
  response: jsonError(
    415,
    'unsupported_media_type',
    'Content-Type must be application/json.',
    requestId,
  ),
});

/** Content-type, size cap, JSON and Zod checks. Call only after auth. */
export async function readJson<T>(
  request: Request,
  schema: ZodType<T>,
  requestId: string,
): Promise<JsonResult<T>> {
  if (!isJsonContentType(request)) return unsupportedMedia(requestId);
  const text = await readCappedText(request);
  if (text === null) return tooLarge(requestId);
  return parseJsonText(text, schema, requestId);
}

/** Like `readJson`, but an empty (or whitespace-only) body is allowed and yields `data: undefined`. */
export async function readOptionalJson<T>(
  request: Request,
  schema: ZodType<T>,
  requestId: string,
): Promise<JsonResult<T | undefined>> {
  const text = await readCappedText(request);
  if (text === null) return tooLarge(requestId);
  if (text.trim() === '') return { ok: true, data: undefined };
  if (!isJsonContentType(request)) return unsupportedMedia(requestId);
  return parseJsonText(text, schema, requestId);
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
