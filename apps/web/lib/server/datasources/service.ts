import * as core from '@noesis/query-engine/datasources';
import type { CreateDatasourceRequest, UpdateDatasourceRequest } from '@noesis/shared';
import { requireRole, type EResult } from '../embed/result';
import { datasourceHasTenantTypeProblem } from '../embed/published-datasets';
import { enforceRateLimit } from './rate-limit';

/**
 * Console mount of the shared datasource service (`@noesis/query-engine/datasources`). The logic moved there so
 * the Lineage app can reuse it; this file only wires the console's role check, rate limiter and Embed
 * tenant-type check. Behaviour is unchanged.
 */
export type DatasourceDeps = core.DatasourceDeps;
export type Ctx = core.Ctx;

const ports: core.DatasourcePorts = {
  requireRole,
  enforceRateLimit,
  datasourceHasTenantTypeProblem,
};

const withPorts = (deps: DatasourceDeps): core.DatasourceCoreDeps => ({ ...deps, ...ports });

export const listDatasources = (deps: DatasourceDeps, ctx: Ctx, workspaceId: string): Promise<EResult<unknown>> =>
  core.listDatasources(withPorts(deps), ctx, workspaceId);
export const createDatasource = (deps: DatasourceDeps, ctx: Ctx, req: CreateDatasourceRequest): Promise<EResult<unknown>> =>
  core.createDatasource(withPorts(deps), ctx, req);
export const getDatasource = (deps: DatasourceDeps, ctx: Ctx, id: string): Promise<EResult<unknown>> =>
  core.getDatasource(withPorts(deps), ctx, id);
export const updateDatasource = (
  deps: DatasourceDeps,
  ctx: Ctx,
  id: string,
  req: UpdateDatasourceRequest,
): Promise<EResult<unknown>> => core.updateDatasource(withPorts(deps), ctx, id, req);
export const deleteDatasource = (deps: DatasourceDeps, ctx: Ctx, id: string): Promise<EResult<unknown>> =>
  core.deleteDatasource(withPorts(deps), ctx, id);
export const testDatasource = (deps: DatasourceDeps, ctx: Ctx, id: string): Promise<EResult<unknown>> =>
  core.testDatasource(withPorts(deps), ctx, id);
export const getSchema = (deps: DatasourceDeps, ctx: Ctx, id: string, schema?: string): Promise<EResult<unknown>> =>
  core.getSchema(withPorts(deps), ctx, id, schema);
