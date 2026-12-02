import type { EmbedChart, EmbedDashboard, EmbedFilter, EmbedQueryRequest, QueryResult } from '@noesis/shared';
import { EmbedError, isAbort } from './errors';
import { decodeClaims } from './jwt';
import type { TokenManager } from './token-manager';
import type { EmbedErrorCode } from './types';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiClientOptions {
  baseUrl: string;
  tokens: TokenManager;
  fetch?: FetchLike;
}

const KNOWN_CODES: ReadonlySet<string> = new Set([
  'validation_failed',
  'unauthenticated',
  'forbidden',
  'not_found',
  'expired_token',
  'rate_limited',
  'unknown_field',
  'invalid_query',
  'datasource_inactive',
  'datasource_unreachable',
  'query_failed',
  'query_timeout',
  'invalid_token',
  'origin_not_allowed',
  'payload_too_large',
  'unsupported_media_type',
  'internal',
]);

const MESSAGES: Record<number, string> = {
  401: 'The embed token was rejected.',
  403: 'This request is not allowed.',
  404: 'The dashboard was not found.',
  429: 'Too many requests. Please retry shortly.',
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Maps an error response to an EmbedError, trusting only the documented envelope. */
function parseError(status: number, body: unknown): EmbedError {
  const err = isRecord(body) && isRecord(body['error']) ? body['error'] : null;
  const rawCode = err && typeof err['code'] === 'string' ? err['code'] : '';
  const requestId = err && typeof err['requestId'] === 'string' ? err['requestId'] : '';
  const message = err && typeof err['message'] === 'string' ? err['message'] : '';
  const code: EmbedErrorCode = KNOWN_CODES.has(rawCode)
    ? (rawCode as EmbedErrorCode)
    : status === 401
      ? 'invalid_token'
      : status === 429
        ? 'rate_limited'
        : 'internal';
  return new EmbedError(code, message || MESSAGES[status] || 'The request failed.', requestId, status);
}

function str(v: unknown): v is string {
  return typeof v === 'string';
}

function validateQueryResult(v: unknown): QueryResult {
  if (
    !isRecord(v) ||
    !Array.isArray(v['columns']) ||
    !Array.isArray(v['rows']) ||
    typeof v['rowCount'] !== 'number' ||
    typeof v['truncated'] !== 'boolean'
  ) {
    throw new EmbedError('invalid_response', 'The server returned an unexpected result.');
  }
  const columns = v['columns'] as unknown[];
  if (!columns.every((c) => isRecord(c) && str(c['key']) && str(c['label']) && (c['role'] === 'dimension' || c['role'] === 'measure'))) {
    throw new EmbedError('invalid_response', 'The server returned an unexpected result.');
  }
  if (!(v['rows'] as unknown[]).every(Array.isArray)) {
    throw new EmbedError('invalid_response', 'The server returned an unexpected result.');
  }
  return v as unknown as QueryResult;
}

const CONTROLS = new Set(['select', 'multi_select', 'date_range']);

function validateDashboard(v: unknown): EmbedDashboard {
  const bad = (): never => {
    throw new EmbedError('invalid_response', 'The server returned an unexpected dashboard.');
  };
  if (!isRecord(v) || !str(v['id']) || !str(v['name']) || !Array.isArray(v['filters']) || !Array.isArray(v['charts'])) {
    return bad();
  }
  for (const f of v['filters'] as unknown[]) {
    if (!isRecord(f) || !str(f['id']) || !str(f['label']) || !CONTROLS.has(String(f['control']))) return bad();
  }
  for (const c of v['charts'] as unknown[]) {
    if (!isRecord(c) || !str(c['id']) || !str(c['title']) || !str(c['type']) || !isRecord(c['viz']) || !isRecord(c['position'])) {
      return bad();
    }
  }
  const prefetched = v['prefetched'];
  const out: Record<string, QueryResult> = {};
  if (prefetched !== undefined) {
    if (!isRecord(prefetched)) return bad();
    for (const [id, r] of Object.entries(prefetched)) out[id] = validateQueryResult(r);
  }
  return { ...(v as unknown as EmbedDashboard), prefetched: out };
}

export type { EmbedChart, EmbedFilter };

export interface ApiClient {
  getDashboard(dashboardId: string, signal?: AbortSignal): Promise<EmbedDashboard>;
  query(body: EmbedQueryRequest, signal?: AbortSignal): Promise<QueryResult>;
}

/**
 * Talks only to the Noesis embed API with the bearer token. No cookies (`credentials: 'omit'`).
 * One retry on 502/504; one refresh-and-retry on `expired_token`.
 */
export function createApiClient(opts: ApiClientOptions): ApiClient {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const doFetch: FetchLike = opts.fetch ?? ((input, init) => fetch(input, init));

  async function request(path: string, method: 'GET' | 'POST', body: unknown, signal?: AbortSignal): Promise<unknown> {
    let gatewayRetried = false;
    let refreshed = false;
    for (;;) {
      const token = await opts.tokens.get();
      let res: Response;
      try {
        res = await doFetch(`${base}${path}`, {
          method,
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          headers: {
            authorization: `Bearer ${token}`,
            accept: 'application/json',
            ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
          ...(signal ? { signal } : {}),
        });
      } catch (e) {
        if (isAbort(e)) throw e;
        throw new EmbedError('network_error', 'The Noesis API could not be reached.');
      }
      if ((res.status === 502 || res.status === 504) && !gatewayRetried) {
        gatewayRetried = true;
        continue;
      }
      let json: unknown = null;
      try {
        json = await res.json();
      } catch (e) {
        if (isAbort(e)) throw e;
        if (res.ok) throw new EmbedError('invalid_response', 'The server returned an unreadable response.', '', res.status);
      }
      if (res.ok) return json;
      const err = parseError(res.status, json);
      if (err.code === 'expired_token' && !refreshed && opts.tokens.canRefresh()) {
        refreshed = true;
        await opts.tokens.refresh();
        continue;
      }
      throw err;
    }
  }

  return {
    async getDashboard(dashboardId, signal) {
      const token = opts.tokens.current();
      const claims = token ? decodeClaims(token) : null;
      if (claims?.aud && claims.aud !== dashboardId) {
        throw new EmbedError('invalid_token', 'The embed token was issued for a different dashboard.');
      }
      const json = await request(`/api/v1/embed/dashboards/${encodeURIComponent(dashboardId)}`, 'GET', undefined, signal);
      return validateDashboard(json);
    },
    async query(body, signal) {
      return validateQueryResult(await request('/api/v1/embed/query', 'POST', body, signal));
    },
  };
}
