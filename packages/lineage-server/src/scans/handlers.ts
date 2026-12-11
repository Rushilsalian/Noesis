import {
  CompareScansRequest,
  CreateScanRequest,
  ImportScanRequest,
  PatchScanRequest,
  SCAN_CONSENT_VERSION,
  ScanCatalogRequest,
} from '@noesis/shared';
import { z } from 'zod';
import { resolveCaller } from '../auth';
import { PlanLimitError, planLimitResponse } from '../entitlements';
import { isJsonContentType, jsonError, newRequestId } from '../http';
import { respond, type Result } from '../result';
import { badParam, guarded, readJson } from '../route-helpers';
import { UuidParam } from '../schemas';
import { createDefaultScanPorts, type ScanPorts } from './ports';
import {
  compareScans,
  completeImport,
  createScan,
  deleteScan,
  getScan,
  importScan,
  listScans,
  patchScan,
  runCatalogStep,
  runParseStep,
} from './service';

type IdContext = { params: Promise<{ id: string }> };

const RawBody = z.looseObject({});

/** Runs a service call and maps a plan-limit throw to the standard 403 body. */
async function run(requestId: string, fn: () => Promise<Result<unknown>>): Promise<Response> {
  try {
    return respond(await fn(), requestId);
  } catch (e) {
    if (e instanceof PlanLimitError) return planLimitResponse(e, requestId);
    throw e;
  }
}

/**
 * Hosted-scan route handlers. Every route: Origin guard (mutations) then session, then Zod, then the service,
 * which checks the workspace role inside its `withUserRls` transaction before any work. Non-members get 404.
 */
export function createScanHandlers(ports: ScanPorts = createDefaultScanPorts()) {
  return {
    collection: {
      /** `POST /api/v1/lineage/scans`. Consent is checked before the plan limits and before anything is read. */
      async POST(request: Request): Promise<Response> {
        const requestId = newRequestId();
        return guarded('POST /api/v1/lineage/scans', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: true },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const raw = await readJson(request, RawBody, requestId);
          if (!raw.ok) return raw.response;
          const consent = (raw.data as { consent?: { hostedNotice?: unknown; version?: unknown } })
            .consent;
          if (consent?.hostedNotice !== true || consent.version !== SCAN_CONSENT_VERSION) {
            return jsonError(
              400,
              'consent_required',
              'Confirm the hosted scan notice to continue.',
              requestId,
            );
          }
          const body = CreateScanRequest.safeParse(raw.data);
          if (!body.success) {
            const details = body.error.issues.map((i) => ({
              path: i.path.join('.'),
              message: i.message,
            }));
            return jsonError(400, 'validation_failed', 'Invalid request.', requestId, details);
          }
          return run(requestId, () => createScan(ports, caller.userId, body.data));
        });
      },
      async GET(request: Request): Promise<Response> {
        const requestId = newRequestId();
        return guarded('GET /api/v1/lineage/scans', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: false },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const ws = UuidParam.safeParse(new URL(request.url).searchParams.get('workspaceId'));
          if (!ws.success) return badParam(requestId, 'workspaceId');
          return run(requestId, () => listScans(ports, caller.userId, ws.data));
        });
      },
    },

    item: {
      async GET(request: Request, ctx: IdContext): Promise<Response> {
        const requestId = newRequestId();
        return guarded('GET /api/v1/lineage/scans/:id', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: false },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const id = UuidParam.safeParse((await ctx.params).id);
          if (!id.success) return badParam(requestId, 'scan id');
          return run(requestId, () => getScan(ports, caller.userId, id.data));
        });
      },
      async PATCH(request: Request, ctx: IdContext): Promise<Response> {
        const requestId = newRequestId();
        return guarded('PATCH /api/v1/lineage/scans/:id', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: true },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const id = UuidParam.safeParse((await ctx.params).id);
          if (!id.success) return badParam(requestId, 'scan id');
          const body = await readJson(request, PatchScanRequest, requestId);
          if (!body.ok) return body.response;
          return run(requestId, () => patchScan(ports, caller.userId, id.data, body.data));
        });
      },
      async DELETE(request: Request, ctx: IdContext): Promise<Response> {
        const requestId = newRequestId();
        return guarded('DELETE /api/v1/lineage/scans/:id', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: true },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const id = UuidParam.safeParse((await ctx.params).id);
          if (!id.success) return badParam(requestId, 'scan id');
          return run(requestId, () => deleteScan(ports, caller.userId, id.data));
        });
      },
    },

    /** `POST /scans/:id/catalog` (maxDuration 60). The body is optional: `{ schemas? }`. */
    catalog: {
      async POST(request: Request, ctx: IdContext): Promise<Response> {
        const requestId = newRequestId();
        return guarded('POST /api/v1/lineage/scans/:id/catalog', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: true },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const id = UuidParam.safeParse((await ctx.params).id);
          if (!id.success) return badParam(requestId, 'scan id');
          let schemas: string[] | undefined;
          const text = await request.text();
          if (text.trim() !== '') {
            if (!isJsonContentType(request)) {
              return jsonError(
                415,
                'unsupported_media_type',
                'Content-Type must be application/json.',
                requestId,
              );
            }
            let raw: unknown;
            try {
              raw = JSON.parse(text);
            } catch {
              return jsonError(
                400,
                'validation_failed',
                'Request body must be valid JSON.',
                requestId,
              );
            }
            const body = ScanCatalogRequest.safeParse(raw);
            if (!body.success)
              return jsonError(400, 'validation_failed', 'Invalid request.', requestId);
            schemas = body.data.schemas;
          }
          return run(requestId, () => runCatalogStep(ports, caller.userId, id.data, schemas));
        });
      },
    },

    /** `POST /scans/:id/parse` (maxDuration 60). */
    parse: {
      async POST(request: Request, ctx: IdContext): Promise<Response> {
        const requestId = newRequestId();
        return guarded('POST /api/v1/lineage/scans/:id/parse', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: true },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const id = UuidParam.safeParse((await ctx.params).id);
          if (!id.success) return badParam(requestId, 'scan id');
          return run(requestId, () => runParseStep(ports, caller.userId, id.data));
        });
      },
    },

    /** `POST /scans/import`: upload a CLI lineage.json as a stored scan (`origin: 'upload'`). */
    import: {
      async POST(request: Request): Promise<Response> {
        const requestId = newRequestId();
        return guarded('POST /api/v1/lineage/scans/import', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: true },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const body = await readJson(request, ImportScanRequest, requestId);
          if (!body.ok) return body.response;
          return run(requestId, () => importScan(ports, caller.userId, body.data));
        });
      },
    },

    complete: {
      async POST(request: Request, ctx: IdContext): Promise<Response> {
        const requestId = newRequestId();
        return guarded('POST /api/v1/lineage/scans/:id/complete', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: true },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const id = UuidParam.safeParse((await ctx.params).id);
          if (!id.success) return badParam(requestId, 'scan id');
          return run(requestId, () => completeImport(ports, caller.userId, id.data));
        });
      },
    },

    /** `POST /scans/compare`: stored-scan compare (plan feature `storedCompare`). */
    compare: {
      async POST(request: Request): Promise<Response> {
        const requestId = newRequestId();
        return guarded('POST /api/v1/lineage/scans/compare', requestId, async () => {
          const caller = await resolveCaller(
            request,
            { allowCli: false, mutating: true },
            requestId,
          );
          if (caller instanceof Response) return caller;
          const body = await readJson(request, CompareScansRequest, requestId);
          if (!body.ok) return body.response;
          return run(requestId, () => compareScans(ports, caller.userId, body.data));
        });
      },
    },
  };
}

export type ScanHandlers = ReturnType<typeof createScanHandlers>;
