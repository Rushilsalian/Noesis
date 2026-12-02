import type { EmbedDashboard, QueryResult } from '@noesis/shared';

function b64url(s: string): string {
  return Buffer.from(s, 'utf8').toString('base64url');
}

/** Unsigned test token: the SDK only decodes the payload. */
export function makeToken(opts: { exp: number; aud?: string }): string {
  return `${b64url('{"alg":"HS256"}')}.${b64url(JSON.stringify({ exp: opts.exp, aud: opts.aud ?? DASH_ID }))}.sig`;
}

export const DASH_ID = '11111111-1111-4111-8111-111111111111';
export const CHART_A = '22222222-2222-4222-8222-222222222222';
export const CHART_B = '33333333-3333-4333-8333-333333333333';

export function result(rows: (string | number | null)[][] = [[1]]): QueryResult {
  return {
    columns: [{ key: 'm', label: 'Revenue', role: 'measure', type: 'measure' }],
    rows,
    rowCount: rows.length,
    truncated: false,
    cache: 'miss',
    durationMs: 3,
  };
}

const viz = {
  stacked: false,
  horizontal: false,
  showLegend: true,
  valueFormat: { style: 'currency' as const, currency: 'INR' as const, notation: 'indian' as const, compact: false, decimals: 2 },
};

export function dashboard(over: Partial<EmbedDashboard> = {}): EmbedDashboard {
  return {
    id: DASH_ID,
    name: 'Sales',
    publishedVersion: 1,
    filters: [
      { id: 'region', label: 'Region', control: 'select' },
      { id: 'plan', label: 'Plan', control: 'multi_select', fixedValue: 'pro' },
    ],
    charts: [
      { id: CHART_A, title: 'Revenue', type: 'kpi', viz, position: { x: 0, y: 0, w: 6, h: 2 } },
      { id: CHART_B, title: 'Orders', type: 'table', viz, position: { x: 6, y: 0, w: 6, h: 4 } },
    ],
    prefetched: {},
    ...over,
  };
}

export interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
  init: RequestInit;
}

export type Handler = (call: Call) => Response | Promise<Response>;

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

export function errorResponse(status: number, code: string, requestId = 'req_1'): Response {
  return json(status, { error: { code, message: `fixed message for ${code}`, requestId } });
}

/** Mock fetch that records calls and delegates to a handler. */
export function mockFetch(handler: Handler): { fetch: (input: string, init?: RequestInit) => Promise<Response>; calls: Call[] } {
  const calls: Call[] = [];
  const fetchFn = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const call: Call = {
      url: input,
      method: init.method ?? 'GET',
      headers: (init.headers ?? {}) as Record<string, string>,
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      init,
    };
    calls.push(call);
    return handler(call);
  };
  return { fetch: fetchFn, calls };
}

export const FAR_FUTURE = Math.floor(Date.now() / 1000) + 3600;
