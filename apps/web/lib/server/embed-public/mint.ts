import {
  API_KEY_REGEX,
  DEFAULT_EMBED_TOKEN_TTL_S,
  Dashboard,
  type Dataset,
  type MintTokenRequest,
} from '@noesis/shared';
import { QueryEngineError, coerceTenantValue } from '@noesis/query-engine';
import { checkMonthlyViewerLimit, hashEmbedViewer } from '../billing/limits';
import { scheduleAfter } from '../embed/engine';
import { DATASET_COLUMNS, rowToDataset } from '../embed/mappers';
import { fail, ok, rateLimited, type Detail, type EResult } from '../embed/result';
import { logEvent } from '../http';
import type { Db } from '../db';
import { rateLimitHit } from '../rate-limit';
import { filterValueIssue } from './filters';
import { signEmbedToken, type SigningKeys } from './jwt';

export const MINT_KEY_LIMIT = 600;
export const MINT_WORKSPACE_LIMIT = 3000;

export interface MintDeps {
  db: Db;
  keys: SigningKeys;
  requestId: string;
  now?: () => number;
}

/** Plaintext key from `Authorization: Bearer nk_...`, or null. */
export function apiKeyFromHeader(request: Request): string | null {
  const m = /^Bearer (nk_[A-Za-z0-9]{43})$/.exec(request.headers.get('authorization') ?? '');
  return m?.[1] && API_KEY_REGEX.test(m[1]) ? m[1] : null;
}

/** Datasets referenced by the published charts and filter targets, workspace scoped. */
async function datasetsOf(db: Db, workspaceId: string, spec: Dashboard): Promise<Map<string, Dataset> | null> {
  const ids = new Set<string>();
  spec.charts.forEach((c) => ids.add(c.datasetId));
  spec.filters.forEach((f) => f.targets.forEach((t) => ids.add(t.datasetId)));
  const out = new Map<string, Dataset>();
  if (ids.size === 0) return out;
  const { data, error } = await db
    .from('noesis_datasets')
    .select(DATASET_COLUMNS)
    .eq('workspace_id', workspaceId)
    .in('id', [...ids]);
  if (error) return null;
  for (const row of data ?? []) {
    const d = rowToDataset(row);
    if (d) out.set(d.id, d);
  }
  return out.size === ids.size ? out : null;
}

/**
 * Mint sequence (server-to-server; the route has already rejected browser requests):
 * key -> rate limit -> dashboard (workspace of the key) -> tenant typing -> filters -> sign.
 * Does NOT call `noesis_embed_authorize` (it denies a null origin; minting has none).
 */
export async function mintToken(
  key: { apiKeyId: string; workspaceId: string },
  req: MintTokenRequest,
  deps: MintDeps,
): Promise<EResult<{ token: string; expiresAt: string; dashboardId: string }>> {
  const { db } = deps;
  // Narrow to wide, one at a time: a denied key bucket never increments the workspace bucket.
  const keyVerdict = await rateLimitHit([{ bucket: 'mint.key', id: key.apiKeyId, limit: MINT_KEY_LIMIT }]);
  if (keyVerdict.state !== 'ok') return rateLimited(keyVerdict.retryAfterS);
  const wsVerdict = await rateLimitHit([{ bucket: 'mint.ws', id: key.workspaceId, limit: MINT_WORKSPACE_LIMIT }]);
  if (wsVerdict.state !== 'ok') return rateLimited(wsVerdict.retryAfterS);

  const { data: dash, error } = await db
    .from('noesis_dashboards')
    .select('id, status, published_spec')
    .eq('id', req.dashboardId)
    .eq('workspace_id', key.workspaceId)
    .maybeSingle();
  if (error) return fail('internal');
  if (!dash) return fail('not_found');
  if (dash.status !== 'published' || dash.published_spec === null) return fail('dashboard_not_published');
  const spec = Dashboard.safeParse(dash.published_spec);
  if (!spec.success) return fail('internal');

  const datasets = await datasetsOf(db, key.workspaceId, spec.data);
  if (!datasets) return fail('internal');
  for (const ds of datasets.values()) {
    if (!ds.embeddable || ds.tenantColumnType === null) return fail('dataset_not_embeddable');
    try {
      coerceTenantValue(ds.tenantColumnType, req.tenantValue);
    } catch (e) {
      if (e instanceof QueryEngineError) return fail('invalid_tenant_value');
      throw e;
    }
  }

  const declared = new Map(spec.data.filters.map((f) => [f.id, f]));
  const fixed = req.fixedFilters ?? {};
  const issues: Detail[] = [];
  for (const id of req.allowedFilters ?? []) {
    if (!declared.has(id)) issues.push({ path: `allowedFilters.${id}`, message: 'Unknown dashboard filter' });
  }
  for (const [id, value] of Object.entries(fixed)) {
    const f = declared.get(id);
    if (!f) {
      issues.push({ path: `fixedFilters.${id}`, message: 'Unknown dashboard filter' });
      continue;
    }
    const msg = filterValueIssue(f, value, datasets);
    if (msg) issues.push({ path: `fixedFilters.${id}`, message: msg });
  }
  if (issues.length > 0) return fail('validation_failed', issues);

  const viewerHash = hashEmbedViewer(key.workspaceId, req.tenantValue, req.userId);
  const mavCheck = await checkMonthlyViewerLimit(
    db,
    key.workspaceId,
    viewerHash,
    deps.now ? deps.now() : undefined,
  );
  if (!mavCheck.allowed) {
    return fail('plan_limit_exceeded', [
      {
        path: 'plan',
        message: `${mavCheck.plan.name} plan allows up to ${mavCheck.plan.maxMav} monthly active viewers.`,
      },
    ]);
  }

  const allowed = req.allowedFilters ?? [...declared.keys()].filter((id) => !(id in fixed));
  const ttl = req.expiresIn ?? DEFAULT_EMBED_TOKEN_TTL_S;
  let signed: Awaited<ReturnType<typeof signEmbedToken>>;
  try {
    signed = await signEmbedToken(
      {
        v: 1,
        aud: req.dashboardId,
        sub: req.userId === undefined ? 'anon' : `u:${req.userId}`,
        ws: key.workspaceId,
        akid: key.apiKeyId,
        tenant_value: req.tenantValue,
        allowed_filters: allowed,
        ...(Object.keys(fixed).length > 0 ? { fixed_filters: fixed } : {}),
      },
      ttl,
      deps.keys,
      deps.now ? { nowMs: deps.now() } : {},
    );
  } catch (e) {
    // A token over the 4 KB cap is a caller error (too many or too large claims), not a 500.
    if (e instanceof Error && e.message === 'token_too_large') {
      return fail('validation_failed', [{ path: 'fixedFilters', message: 'The token would be too large' }]);
    }
    logEvent({ requestId: deps.requestId, route: 'embed-tokens', event: 'sign_failed' });
    return fail('internal');
  }

  // Ids only: never the token, the key, sub or the tenant value.
  scheduleAfter(async () => {
    const events: {
      workspace_id: string;
      event_type: string;
      quantity: number;
      metadata: Record<string, string>;
    }[] = [
      {
        workspace_id: key.workspaceId,
        event_type: 'embed.token_minted',
        quantity: 1,
        metadata: { apiKeyId: key.apiKeyId, dashboardId: req.dashboardId },
      },
    ];
    if (!mavCheck.alreadySeen) {
      events.push({
        workspace_id: key.workspaceId,
        event_type: 'embed.viewer_seen',
        quantity: 1,
        metadata: { apiKeyId: key.apiKeyId, dashboardId: req.dashboardId, viewerHash },
      });
    }
    const r = await db.from('noesis_usage_events').insert(events);
    if (r.error) {
      logEvent({
        requestId: deps.requestId,
        route: 'embed-tokens',
        event: 'usage_event_failed',
        ...(r.error.code ? { pgCode: r.error.code } : {}),
      });
    }
  });
  return ok(
    { token: signed.token, expiresAt: signed.expiresAt.toISOString(), dashboardId: req.dashboardId },
    201,
  );
}
