import { z } from 'zod';
import { ApiError, type ApiErrorCode } from '@noesis/shared';

export interface ClientError {
  status: number;
  code: ApiErrorCode | 'network' | 'bad_response';
  message: string;
  requestId?: string;
  details?: { path: string; message: string }[];
}

export type ApiResult<T> = { ok: true; data: T; status: number } | { ok: false; error: ClientError };

/** Accepts `{ [key]: value }` envelopes as well as bare bodies. */
export function unwrap(body: unknown, key: string): unknown {
  if (body && typeof body === 'object' && !Array.isArray(body) && key in body) {
    return (body as Record<string, unknown>)[key];
  }
  return body;
}

const FALLBACK_MESSAGES: Partial<Record<ClientError['code'], string>> = {
  network: 'Could not reach the server. Check your connection and try again.',
  bad_response: 'The server sent a response this page does not understand.',
  unauthenticated: 'Your session has expired. Sign in again.',
  forbidden: 'You do not have permission to do this.',
  not_found: 'That item no longer exists.',
  version_conflict: 'Someone else changed this. Reload to see the latest version.',
};

/** Single user-facing string for an error: server message, details and request id. */
export function describeError(e: ClientError): string {
  const base = e.message || FALLBACK_MESSAGES[e.code] || 'Something went wrong.';
  const details = e.details?.length
    ? ` (${e.details
        .slice(0, 3)
        .map((d) => (d.path ? `${d.path}: ${d.message}` : d.message))
        .join('; ')})`
    : '';
  const ref = e.requestId ? ` Reference: ${e.requestId}.` : '';
  return `${base}${details}${ref}`;
}

export function parseErrorBody(status: number, body: unknown): ClientError {
  const parsed = ApiError.safeParse(body);
  if (parsed.success) {
    const { code, message, requestId, details } = parsed.data.error;
    return { status, code, message, requestId, ...(details ? { details } : {}) };
  }
  if (status === 401) return { status, code: 'unauthenticated', message: FALLBACK_MESSAGES.unauthenticated ?? '' };
  if (status === 403) return { status, code: 'forbidden', message: FALLBACK_MESSAGES.forbidden ?? '' };
  if (status === 404) return { status, code: 'not_found', message: FALLBACK_MESSAGES.not_found ?? '' };
  return { status, code: 'internal', message: 'Something went wrong on the server.' };
}

export interface CallOptions<T> {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Schema for the (unwrapped) success body. Omit when the response has no body. */
  schema?: z.ZodType<T>;
  /** Envelope key to unwrap before validating. */
  key?: string;
  signal?: AbortSignal | undefined;
}

/** Typed fetch against the v1 API. Success bodies are always validated with Zod schemas. */
export async function call<T = undefined>(url: string, opts: CallOptions<T> = {}): Promise<ApiResult<T>> {
  const method = opts.method ?? 'GET';
  let res: Response;
  try {
    const init: RequestInit = { method, cache: 'no-store' };
    if (opts.body !== undefined) {
      init.headers = { 'content-type': 'application/json' };
      init.body = JSON.stringify(opts.body);
    }
    if (opts.signal) init.signal = opts.signal;
    res = await fetch(url, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    return { ok: false, error: { status: 0, code: 'network', message: FALLBACK_MESSAGES.network ?? '' } };
  }
  const text = await res.text().catch(() => '');
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!res.ok) return { ok: false, error: parseErrorBody(res.status, body) };
  if (!opts.schema) return { ok: true, data: undefined as T, status: res.status };
  const parsed = opts.schema.safeParse(opts.key ? unwrap(body, opts.key) : body);
  if (!parsed.success) {
    return {
      ok: false,
      error: { status: res.status, code: 'bad_response', message: FALLBACK_MESSAGES.bad_response ?? '' },
    };
  }
  return { ok: true, data: parsed.data, status: res.status };
}
