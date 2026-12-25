import {
  CreateReportRequest,
  DeviceApproveRequest,
  DeviceStartRequest,
  DeviceTokenRequest,
  PatchReportRequest,
} from '@noesis/shared';
import { getSessionUserId, resolveCaller } from '../auth';
import { isCronAuthorized, runCleanup } from '../cleanup';
import {
  approveDeviceCode,
  clientIp,
  denyDeviceCode,
  exchangeDeviceCode,
  hashIp,
  listCliTokens,
  lookupDeviceCode,
  requestCountry,
  requestUserAgent,
  revokeCliToken,
  revokeCurrentToken,
  startDeviceFlow,
} from '../devices';
import { jsonError, jsonOk, logEvent, newRequestId } from '../http';
import { resolvePublicBase } from '../public-base';
import {
  completeReport,
  createReport,
  deleteReport,
  listReports,
  lookupReportBySlug,
  patchReport,
} from '../reports';
import { respond, type Result } from '../result';
import { badParam, guarded, readJson } from '../route-helpers';
import { UuidParam } from '../schemas';

export type IdContext = { params: Promise<{ id: string }> };
export type SlugContext = { params: Promise<{ slug: string }> };

export function createReportsHandlers() {
  return {
    async POST(request: Request): Promise<Response> {
      const requestId = newRequestId();
      return guarded('POST /api/v1/lineage/reports', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: true, mutating: true }, requestId);
        if (caller instanceof Response) return caller;
        const body = await readJson(request, CreateReportRequest, requestId);
        if (!body.ok) return body.response;
        return respond(await createReport(caller.userId, body.data), requestId);
      });
    },
    async GET(request: Request): Promise<Response> {
      const requestId = newRequestId();
      return guarded('GET /api/v1/lineage/reports', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: true, mutating: false }, requestId);
        if (caller instanceof Response) return caller;
        return respond(await listReports(caller.userId), requestId);
      });
    },
  };
}

export function createReportHandlers() {
  return {
    async PATCH(request: Request, ctx: IdContext): Promise<Response> {
      const requestId = newRequestId();
      return guarded('PATCH /api/v1/lineage/reports/:id', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
        if (caller instanceof Response) return caller;
        const id = UuidParam.safeParse((await ctx.params).id);
        if (!id.success) return badParam(requestId, 'report id');
        const body = await readJson(request, PatchReportRequest, requestId);
        if (!body.ok) return body.response;
        return respond(await patchReport(caller.userId, id.data, body.data), requestId);
      });
    },
    async DELETE(request: Request, ctx: IdContext): Promise<Response> {
      const requestId = newRequestId();
      return guarded('DELETE /api/v1/lineage/reports/:id', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
        if (caller instanceof Response) return caller;
        const id = UuidParam.safeParse((await ctx.params).id);
        if (!id.success) return badParam(requestId, 'report id');
        return respond(await deleteReport(caller.userId, id.data), requestId);
      });
    },
  };
}

export function createReportCompleteHandlers() {
  return {
    async POST(request: Request, ctx: IdContext): Promise<Response> {
      const requestId = newRequestId();
      return guarded('POST /api/v1/lineage/reports/:id/complete', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: true, mutating: true }, requestId);
        if (caller instanceof Response) return caller;
        const id = UuidParam.safeParse((await ctx.params).id);
        if (!id.success) return badParam(requestId, 'report id');
        return respond(await completeReport(caller.userId, id.data), requestId);
      });
    },
  };
}

export function createReportBySlugHandlers() {
  return {
    async GET(_request: Request, ctx: SlugContext): Promise<Response> {
      const requestId = newRequestId();
      return guarded('GET /api/v1/lineage/reports/by-slug/:slug', requestId, async () => {
        const { slug } = await ctx.params;
        const viewerId = await getSessionUserId();
        const result = await lookupReportBySlug(slug, viewerId);
        if (!result.found) return jsonError(404, 'not_found', 'Report not found.', requestId);
        const res = jsonOk(result.body, 200, requestId);
        res.headers.set('X-Robots-Tag', 'noindex');
        return res;
      });
    },
  };
}

export interface DeviceHandlerOptions {
  /** The mounting app's own public URL (never shared between apps). Falls back to the request origin. */
  publicBaseUrl?: () => string | undefined;
}

/**
 * Unauthenticated by design (the CLI has no credentials yet); limited to 10 codes per IP hash
 * per hour in the database. The body is optional: { clientName?, clientVersion? }.
 */
export function createCliDeviceHandlers(options: DeviceHandlerOptions = {}) {
  return {
    async POST(request: Request): Promise<Response> {
      const requestId = newRequestId();
      return guarded('POST /api/v1/cli/device', requestId, async () => {
        const text = await request.text();
        let raw: unknown = {};
        if (text.trim() !== '') {
          try {
            raw = JSON.parse(text);
          } catch {
            return jsonError(400, 'validation_failed', 'Request body must be valid JSON.', requestId);
          }
        }
        const parsed = DeviceStartRequest.safeParse(raw);
        if (!parsed.success) {
          const details = parsed.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          }));
          return jsonError(400, 'validation_failed', 'Invalid request.', requestId, details);
        }
        // Throws (-> generic 500) in production when IP_HASH_SECRET is missing.
        const ipHash = hashIp(clientIp(request));
        return respond(
          await startDeviceFlow(
            {
              ipHash,
              country: requestCountry(request),
              userAgent: requestUserAgent(request),
              client: parsed.data,
            },
            resolvePublicBase(options.publicBaseUrl?.(), request),
          ),
          requestId,
        );
      });
    },
  };
}

type UserCodeAction = (userId: string, userCode: string) => Promise<Result<unknown>>;

function createUserCodeHandler(route: string, action: UserCodeAction) {
  return {
    async POST(request: Request): Promise<Response> {
      const requestId = newRequestId();
      return guarded(route, requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
        if (caller instanceof Response) return caller;
        const body = await readJson(request, DeviceApproveRequest, requestId);
        if (!body.ok) return body.response;
        return respond(await action(caller.userId, body.data.userCode), requestId);
      });
    },
  };
}

export const createCliDeviceApproveHandlers = () =>
  createUserCodeHandler('POST /api/v1/cli/device/approve', approveDeviceCode);
export const createCliDeviceDenyHandlers = () =>
  createUserCodeHandler('POST /api/v1/cli/device/deny', denyDeviceCode);
/** Session-only: returns server-derived context for the code the user typed. */
export const createCliDeviceLookupHandlers = () =>
  createUserCodeHandler('POST /api/v1/cli/device/lookup', lookupDeviceCode);

/** Authenticated by possession of the device code (only its SHA-256 is stored). */
export function createCliDeviceTokenHandlers() {
  return {
    async POST(request: Request): Promise<Response> {
      const requestId = newRequestId();
      return guarded('POST /api/v1/cli/device/token', requestId, async () => {
        const body = await readJson(request, DeviceTokenRequest, requestId);
        if (!body.ok) return body.response;
        return respond(await exchangeDeviceCode(body.data.deviceCode), requestId);
      });
    },
  };
}

export function createCliTokensHandlers() {
  return {
    async GET(request: Request): Promise<Response> {
      const requestId = newRequestId();
      return guarded('GET /api/v1/cli/tokens', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: false, mutating: false }, requestId);
        if (caller instanceof Response) return caller;
        return respond(await listCliTokens(caller.userId), requestId);
      });
    },
  };
}

export function createCliTokenHandlers() {
  return {
    async DELETE(request: Request, ctx: IdContext): Promise<Response> {
      const requestId = newRequestId();
      return guarded('DELETE /api/v1/cli/tokens/:id', requestId, async () => {
        const caller = await resolveCaller(request, { allowCli: false, mutating: true }, requestId);
        if (caller instanceof Response) return caller;
        const id = UuidParam.safeParse((await ctx.params).id);
        if (!id.success) return badParam(requestId, 'token id');
        return respond(await revokeCliToken(caller.userId, id.data), requestId);
      });
    },
  };
}

/** CLI logout: authenticated by the nlc_ bearer, revokes exactly that token. 204 on success. */
export function createCliTokenCurrentHandlers() {
  return {
    async DELETE(request: Request): Promise<Response> {
      const requestId = newRequestId();
      return guarded('DELETE /api/v1/cli/tokens/current', requestId, async () => {
        if (request.headers.get('authorization') === null) {
          return jsonError(401, 'unauthenticated', 'Bearer token required.', requestId);
        }
        const caller = await resolveCaller(request, { allowCli: true, mutating: true }, requestId);
        if (caller instanceof Response) return caller;
        if (caller.via !== 'cli' || !caller.tokenId) {
          return jsonError(401, 'unauthenticated', 'Bearer token required.', requestId);
        }
        return respond(await revokeCurrentToken(caller.userId, caller.tokenId), requestId);
      });
    },
  };
}

const CRON_ROUTE = 'GET /api/cron/lineage-cleanup';

export function createLineageCleanupHandlers() {
  return {
    async GET(request: Request): Promise<Response> {
      const requestId = newRequestId();
      if (!isCronAuthorized(request)) {
        return jsonError(401, 'unauthenticated', 'Unauthorized.', requestId);
      }
      try {
        const counts = await runCleanup();
        console.error(JSON.stringify({ requestId, route: CRON_ROUTE, event: 'cleanup', ...counts }));
        return jsonOk(counts, 200, requestId);
      } catch {
        logEvent({ requestId, route: CRON_ROUTE, event: 'unhandled' });
        return jsonError(500, 'internal', 'Something went wrong.', requestId);
      }
    },
  };
}

type Wrap = <A extends unknown[]>(
  handler: (...args: A) => Promise<Response>,
) => (...args: A) => Promise<Response>;

type Methods = Record<string, (...args: never[]) => Promise<Response>>;

function wrapAll<T extends Methods>(group: T, wrap: Wrap): T {
  const out: Record<string, unknown> = {};
  for (const [key, fn] of Object.entries(group)) {
    out[key] = wrap(fn as (...args: unknown[]) => Promise<Response>);
  }
  return out as T;
}

export interface LineageApiOptions extends DeviceHandlerOptions {
  /** Applied to every handler, e.g. `legacyMount` on the deprecated apps/web mounts. */
  wrap?: Wrap;
}

/** All `/api/v1/lineage/reports*` and `/api/v1/cli/*` handlers for one mounting app. */
export function createLineageApi(options: LineageApiOptions = {}) {
  const wrap: Wrap = options.wrap ?? ((h) => h);
  return {
    reports: wrapAll(createReportsHandlers(), wrap),
    report: wrapAll(createReportHandlers(), wrap),
    reportComplete: wrapAll(createReportCompleteHandlers(), wrap),
    reportBySlug: wrapAll(createReportBySlugHandlers(), wrap),
    cliDevice: wrapAll(createCliDeviceHandlers(options), wrap),
    cliDeviceApprove: wrapAll(createCliDeviceApproveHandlers(), wrap),
    cliDeviceDeny: wrapAll(createCliDeviceDenyHandlers(), wrap),
    cliDeviceLookup: wrapAll(createCliDeviceLookupHandlers(), wrap),
    cliDeviceToken: wrapAll(createCliDeviceTokenHandlers(), wrap),
    cliTokens: wrapAll(createCliTokensHandlers(), wrap),
    cliToken: wrapAll(createCliTokenHandlers(), wrap),
    cliTokenCurrent: wrapAll(createCliTokenCurrentHandlers(), wrap),
  };
}
