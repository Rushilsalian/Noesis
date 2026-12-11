import { createHash } from 'node:crypto';
import { z } from 'zod';
import { withUserRls } from '@noesis/db/rls';
import { createServiceSupabase } from '@noesis/db/service';
import { getConnector, openTestSession } from '@noesis/query-engine/connectors';
import {
  createDatasource,
  deleteDatasource,
  fail,
  getDatasource,
  listDatasources,
  rateLimited,
  testDatasource,
  updateDatasource,
  type Ctx,
  type DatasourceCoreDeps,
  type DatasourcePorts,
  type Db,
  type DsResult,
  type RateLimitSpec,
} from '@noesis/query-engine/datasources';
import { assertHostAllowed } from '@noesis/query-engine/net';
import { loadKeyring } from '@noesis/query-engine/secrets';
import { CreateDatasourceRequest, UpdateDatasourceRequest, type MemberRole } from '@noesis/shared';
import { resolveCaller } from './auth';
import { assertLineageLimit, PlanLimitError, planLimitResponse } from './entitlements';
import { jsonError, jsonOk, logEvent, newRequestId } from './http';
import { badParam, guarded, readJson } from './route-helpers';
import { UuidParam } from './schemas';

const RANK: Record<MemberRole, number> = { owner: 0, admin: 1, editor: 2, viewer: 3 };

/** Durable fixed-window limiter (`noesis_rate_limit_hit`), the same one the console uses. Fails closed. */
async function enforceRateLimit(
  db: Db,
  spec: RateLimitSpec,
  userId: string,
  workspaceId: string,
): Promise<DsResult<never> | null> {
  const key = (suffix: string, id: string) => createHash('sha256').update(`${spec.bucket}:${suffix}:${id}`).digest('hex');
  try {
    const { data, error } = await db.rpc('noesis_rate_limit_hit', {
      p_keys: [key('u', userId), key('w', workspaceId)],
      p_limits: [spec.perUser, spec.perWorkspace],
      p_window_seconds: Math.max(1, Math.round(spec.windowMs / 1000)),
    });
    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row || typeof row.allowed !== 'boolean') return rateLimited(5);
    return row.allowed ? null : rateLimited(Math.max(1, Math.min(3600, Number(row.retry_after_s) || 1)));
  } catch {
    return rateLimited(5);
  }
}

/**
 * Embeddable datasets can depend on a datasource's tenant column type, which only the console can verify. From the
 * Lineage app, re-testing a datasource that backs an embeddable dataset stays inactive (fail closed) and the
 * console re-test clears it.
 */
async function datasourceHasEmbeddableDatasets(db: Db, workspaceId: string, datasourceId: string): Promise<boolean> {
  const { data, error } = await db
    .from('noesis_datasets')
    .select('id')
    .eq('workspace_id', workspaceId)
    .eq('datasource_id', datasourceId)
    .eq('embeddable', true)
    .limit(1);
  return Boolean(error) || (Array.isArray(data) && data.length > 0);
}

/** Datasource service wiring for the Lineage app (service-role client behind explicit role checks, as in the console). */
export function createLineageDatasourceDeps(userId: string, db: Db = createServiceSupabase()): DatasourceCoreDeps {
  const ports: DatasourcePorts = {
    async requireRole(client, uid, workspaceId, min) {
      const { data, error } = await client
        .from('noesis_workspace_members')
        .select('role')
        .eq('workspace_id', workspaceId)
        .eq('user_id', uid)
        .maybeSingle();
      if (error) return { ok: false, result: fail('internal') };
      const role = (data as { role?: MemberRole } | null)?.role;
      if (!role || !(role in RANK)) return { ok: false, result: fail('not_found') };
      return RANK[role] <= RANK[min] ? { ok: true, role } : { ok: false, result: fail('forbidden') };
    },
    enforceRateLimit: (spec, uid, workspaceId) => enforceRateLimit(db, spec, uid, workspaceId),
    datasourceHasTenantTypeProblem: (client, ds) => datasourceHasEmbeddableDatasets(client, ds.workspaceId, ds.id),
    // Non-demo creates hold the plan-limit advisory lock until the insert has committed, so two concurrent
    // creates cannot both pass the `datasources` limit (spec section 6).
    withCreateLock: (workspaceId, run) =>
      withUserRls(userId, async (tx) => {
        await assertLineageLimit(tx, workspaceId, 'datasource');
        return run();
      }),
  };
  return {
    db,
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
    env: process.env,
    keyring: () => loadKeyring(process.env),
    getConnector,
    openTestSession: (ds) => openTestSession(ds),
    assertHostAllowed: (host, user) => assertHostAllowed(host, user ? { user } : {}),
    log: logEvent,
    ...ports,
  };
}

type IdContext = { params: Promise<{ id: string }> };
type DsContext = { params: Promise<{ id: string; dsId: string }> };

const RawBody = z.looseObject({});

function respondDs(r: DsResult<unknown>, requestId: string): Response {
  if (!r.ok) {
    const res = jsonError(r.status, r.code, r.message, requestId, r.details);
    if (r.retryAfterS !== undefined) res.headers.set('Retry-After', String(Math.max(1, Math.ceil(r.retryAfterS))));
    return res;
  }
  if (r.status === 204) {
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', 'x-request-id': requestId } });
  }
  return jsonOk(r.body, r.status, requestId);
}

export type DatasourceHandlerDeps = (userId: string) => DatasourceCoreDeps;

/**
 * Datasource routes under `/api/v1/workspaces/:id/datasources...`, mirroring the console's. Pipeline: Origin guard
 * (mutations), session, path and body validation, then the shared service, which checks the workspace role before
 * any work. The path workspace id is authoritative: a datasource of another workspace is a 404.
 */
export function createDatasourceHandlers(makeDeps: DatasourceHandlerDeps = createLineageDatasourceDeps) {
  async function run(
    request: Request,
    route: string,
    mutating: boolean,
    fn: (c: { deps: DatasourceCoreDeps; ctx: Ctx; requestId: string; userId: string }) => Promise<DsResult<unknown> | Response>,
  ): Promise<Response> {
    const requestId = newRequestId();
    return guarded(route, requestId, async () => {
      const caller = await resolveCaller(request, { allowCli: false, mutating }, requestId);
      if (caller instanceof Response) return caller;
      try {
        const out = await fn({
          deps: makeDeps(caller.userId),
          ctx: { userId: caller.userId, requestId, route },
          requestId,
          userId: caller.userId,
        });
        return out instanceof Response ? out : respondDs(out, requestId);
      } catch (e) {
        if (e instanceof PlanLimitError) return planLimitResponse(e, requestId);
        throw e;
      }
    });
  }

  /**
   * Membership first (the service-role lookup below must not run for a non-member, so it cannot be a timing or
   * existence oracle), then the datasource must belong to the workspace in the path. Null means proceed.
   */
  async function inWorkspace(
    deps: DatasourceCoreDeps,
    userId: string,
    workspaceId: string,
    id: string,
  ): Promise<DsResult<never> | null> {
    const access = await deps.requireRole(deps.db, userId, workspaceId, 'viewer');
    if (!access.ok) return access.result;
    const { data } = await deps.db
      .from('noesis_datasources')
      .select('id')
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .maybeSingle();
    return data !== null && data !== undefined ? null : fail('not_found');
  }

  return {
    collection: {
      async GET(request: Request, ctx: IdContext): Promise<Response> {
        return run(request, 'GET /api/v1/workspaces/:id/datasources', false, async ({ deps, ctx: c, requestId }) => {
          const ws = UuidParam.safeParse((await ctx.params).id);
          if (!ws.success) return badParam(requestId, 'workspace id');
          return listDatasources(deps, c, ws.data);
        });
      },
      async POST(request: Request, ctx: IdContext): Promise<Response> {
        return run(request, 'POST /api/v1/workspaces/:id/datasources', true, async ({ deps, ctx: c, requestId }) => {
          const ws = UuidParam.safeParse((await ctx.params).id);
          if (!ws.success) return badParam(requestId, 'workspace id');
          const raw = await readJson(request, RawBody, requestId);
          if (!raw.ok) return raw.response;
          const supplied = (raw.data as { workspaceId?: unknown }).workspaceId;
          if (supplied !== undefined && supplied !== ws.data) return badParam(requestId, 'workspaceId');
          const body = CreateDatasourceRequest.safeParse({ ...raw.data, workspaceId: ws.data });
          if (!body.success) {
            const details = body.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
            return jsonError(400, 'validation_failed', 'Invalid request.', requestId, details);
          }
          return createDatasource(deps, c, body.data);
        });
      },
    },
    item: {
      async GET(request: Request, ctx: DsContext): Promise<Response> {
        return run(request, 'GET /api/v1/workspaces/:id/datasources/:dsId', false, async ({ deps, ctx: c, requestId }) => {
          const p = await ctx.params;
          const ws = UuidParam.safeParse(p.id);
          const id = UuidParam.safeParse(p.dsId);
          if (!ws.success || !id.success) return badParam(requestId, 'id');
          {
            const denied = await inWorkspace(deps, c.userId, ws.data, id.data);
            if (denied) return denied;
          }
          return getDatasource(deps, c, id.data);
        });
      },
      async PATCH(request: Request, ctx: DsContext): Promise<Response> {
        return run(request, 'PATCH /api/v1/workspaces/:id/datasources/:dsId', true, async ({ deps, ctx: c, requestId }) => {
          const p = await ctx.params;
          const ws = UuidParam.safeParse(p.id);
          const id = UuidParam.safeParse(p.dsId);
          if (!ws.success || !id.success) return badParam(requestId, 'id');
          const body = await readJson(request, UpdateDatasourceRequest, requestId);
          if (!body.ok) return body.response;
          {
            const denied = await inWorkspace(deps, c.userId, ws.data, id.data);
            if (denied) return denied;
          }
          return updateDatasource(deps, c, id.data, body.data);
        });
      },
      async DELETE(request: Request, ctx: DsContext): Promise<Response> {
        return run(request, 'DELETE /api/v1/workspaces/:id/datasources/:dsId', true, async ({ deps, ctx: c, requestId }) => {
          const p = await ctx.params;
          const ws = UuidParam.safeParse(p.id);
          const id = UuidParam.safeParse(p.dsId);
          if (!ws.success || !id.success) return badParam(requestId, 'id');
          {
            const denied = await inWorkspace(deps, c.userId, ws.data, id.data);
            if (denied) return denied;
          }
          return deleteDatasource(deps, c, id.data);
        });
      },
    },
    test: {
      async POST(request: Request, ctx: DsContext): Promise<Response> {
        return run(request, 'POST /api/v1/workspaces/:id/datasources/:dsId/test', true, async ({ deps, ctx: c, requestId }) => {
          const p = await ctx.params;
          const ws = UuidParam.safeParse(p.id);
          const id = UuidParam.safeParse(p.dsId);
          if (!ws.success || !id.success) return badParam(requestId, 'id');
          {
            const denied = await inWorkspace(deps, c.userId, ws.data, id.data);
            if (denied) return denied;
          }
          return testDatasource(deps, c, id.data);
        });
      },
    },
  };
}
