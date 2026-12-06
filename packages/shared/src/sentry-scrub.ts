const SENSITIVE_KEYS =
  /^(authorization|cookie|set-cookie|x-api-key|x-razorpay-signature|x-supabase-api-key|token|secret|password|apikey|api_key|apiKey|key|access_token|refresh_token)$/i;

const SENSITIVE_QUERY_PARAMS = ['token', 'key', 'secret', 'code', 'password', 'api_key'];

export interface ScrubbableEvent {
  request?: {
    headers?: Record<string, string>;
    query_string?: string | Record<string, unknown>;
    url?: string;
    data?: unknown;
  };
  user?: {
    id?: string | number;
    email?: string;
    ip_address?: string;
    username?: string;
    [k: string]: unknown;
  };
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  [k: string]: unknown;
}

function scrubRecord(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.test(k)) {
      out[k] = '[Filtered]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = scrubRecord(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function scrubUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const p of SENSITIVE_QUERY_PARAMS) {
      if (parsed.searchParams.has(p)) {
        parsed.searchParams.set(p, '[Filtered]');
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/** Strips auth headers, query tokens, and user PII from outgoing Sentry events. */
export function scrubSentryEvent<T extends ScrubbableEvent>(event: T): T {
  const copy = { ...event };

  if (copy.request) {
    const req = { ...copy.request };
    if (req.headers) {
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        headers[k] = SENSITIVE_KEYS.test(k) ? '[Filtered]' : v;
      }
      req.headers = headers;
    }
    if (typeof req.url === 'string') {
      req.url = scrubUrl(req.url);
    }
    if (typeof req.query_string === 'string') {
      const params = new URLSearchParams(req.query_string);
      for (const p of SENSITIVE_QUERY_PARAMS) {
        if (params.has(p)) params.set(p, '[Filtered]');
      }
      req.query_string = params.toString();
    } else if (req.query_string && typeof req.query_string === 'object') {
      req.query_string = scrubRecord(req.query_string);
    }
    if ('data' in req) {
      delete req.data;
    }
    copy.request = req;
  }

  if (copy.user) {
    const user = { ...copy.user };
    delete user.email;
    delete user.ip_address;
    delete user.username;
    copy.user = user;
  }

  if (copy.extra) {
    copy.extra = scrubRecord(copy.extra);
  }
  if (copy.contexts) {
    copy.contexts = scrubRecord(copy.contexts);
  }

  return copy;
}
