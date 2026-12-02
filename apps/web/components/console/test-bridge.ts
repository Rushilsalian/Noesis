import { vi } from 'vitest';

/**
 * Test-only: routes the console's `fetch` calls straight into the real Next.js route
 * handlers, so the console's own parsers see exactly what the server sends. Mirrors a
 * same-origin browser request (Origin header set on non-GET).
 */
export const BASE = 'https://app.example.com';

export type RouteCtx = { params: Promise<Record<string, string>> };

export interface BridgeRoute {
  method: string;
  /** Path pattern with `:name` params, e.g. `/api/v1/dashboards/:id/charts/:chartId`. */
  path: string;
  // Route handlers declare narrower ctx types (`{ id: string }`); the bridge supplies a superset.
  handler: (request: Request, ctx: never) => Promise<Response>;
}

function compile(path: string): RegExp {
  return new RegExp(`^${path.replace(/:([A-Za-z]+)/g, '(?<$1>[^/]+)')}$`);
}

export function installBridge(routes: BridgeRoute[]): { requests: Request[] } {
  const compiled = routes.map((r) => ({ ...r, re: compile(r.path) }));
  const requests: Request[] = [];
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input, BASE);
    const method = (init.method ?? 'GET').toUpperCase();
    const route = compiled.find((r) => r.method === method && r.re.test(url.pathname));
    if (!route) throw new Error(`No bridged route for ${method} ${url.pathname}`);
    const params = { ...(route.re.exec(url.pathname)?.groups ?? {}) };
    const headers = new Headers(init.headers);
    if (method !== 'GET') headers.set('origin', BASE);
    const request = new Request(url, {
      method,
      headers,
      ...(init.body !== undefined && init.body !== null ? { body: init.body as string } : {}),
    });
    requests.push(request.clone());
    return (route.handler as (r: Request, c: RouteCtx) => Promise<Response>)(request, {
      params: Promise.resolve(params),
    });
  });
  return { requests };
}
