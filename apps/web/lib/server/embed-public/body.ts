import type { ZodType } from 'zod';
import { fail, type Detail, type EResult } from '../embed/result';
import { isJsonContentType } from '../http';

/**
 * Reads a JSON body with a hard byte cap: Content-Length is checked first, then the stream is
 * counted as it is read and cancelled as soon as the cap is exceeded (a lying or absent
 * Content-Length cannot make the server buffer more than `maxBytes`).
 */
export async function readCappedJson<T>(
  request: Request,
  schema: ZodType<T>,
  maxBytes: number,
): Promise<{ ok: true; data: T } | { ok: false; result: EResult<never> }> {
  if (!isJsonContentType(request)) return { ok: false, result: fail('unsupported_media_type') };
  const declared = request.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) {
    return { ok: false, result: fail('payload_too_large') };
  }
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, result: fail('validation_failed') };
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return { ok: false, result: fail('payload_too_large') };
    }
    chunks.push(value);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return { ok: false, result: fail('validation_failed') };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const details: Detail[] = parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return { ok: false, result: fail('validation_failed', details) };
  }
  return { ok: true, data: parsed.data };
}
