import {
  apiErrorBody,
  getLineagePlanDefinition,
  type LineageBillingSummary,
  type LineagePlanLimits,
  type LineagePlanSlug,
  type PlanLimitInfo,
} from '@noesis/shared';

/** The slice of a `pg` client these checks need. A `PoolClient` from `withUserRls` satisfies it. */
export interface EntitlementTx {
  query<R = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: R[] }>;
}

/** What a gated route is about to create. `storedCompare` is a feature gate; `scanObjects` checks one scan's object count. */
export type LineageLimitKind =
  | 'hostedScan'
  | 'datasource'
  | 'storedScan'
  | 'privateReport'
  | 'member'
  | 'storedCompare'
  | 'scanObjects';

export interface LineageEntitlement {
  readonly plan: LineagePlanSlug;
  readonly status: LineageBillingSummary['status'];
  readonly currentPeriodEnd: string | null;
  readonly limits: LineagePlanLimits;
  readonly usage: LineageBillingSummary['usage'];
  /** Start of the next UTC month, when the monthly scan quota resets. */
  readonly hostedScansResetAt: string;
}

/** Thrown inside the route's `withUserRls` transaction; map it with `planLimitResponse`. */
export class PlanLimitError extends Error {
  readonly code = 'plan_limit_exceeded' as const;
  readonly status = 403 as const;
  constructor(readonly info: PlanLimitInfo) {
    super('plan_limit_exceeded');
    this.name = 'PlanLimitError';
  }
}

/** 403 `plan_limit_exceeded`: the standard error envelope plus `{limit, used, plan, resetAt?}` at the top level. */
export function planLimitResponse(err: PlanLimitError, requestId: string): Response {
  return Response.json(
    {
      ...apiErrorBody('plan_limit_exceeded', 'The plan limit has been reached', requestId),
      ...err.info,
    },
    { status: 403, headers: { 'Cache-Control': 'no-store', 'x-request-id': requestId } },
  );
}

function monthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

function nextMonthStartUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
}

interface SubscriptionRow {
  plan: string | null;
  target_plan: string | null;
  status: string;
  current_period_end: Date | string | null;
  current_end: Date | string | null;
}

interface UsageRow {
  hosted_scans_month: number | string;
  datasource_count: number | string;
  stored_scan_count: number | string;
  private_report_count: number | string;
  member_count: number | string;
}

function toIso(v: Date | string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const LINEAGE_PLAN_VALUES: readonly string[] = ['lineage_free', 'lineage_pro', 'lineage_team'];

/**
 * Effective Lineage entitlement of a workspace. Call inside the route's `withUserRls` transaction.
 *
 * Takes `pg_advisory_xact_lock(hashtext('noesis_lineage:' || workspace_id))` first, so two concurrent creates
 * for one workspace serialize until the transaction ends. Reads the active or grace `lineage` subscription
 * (no row, or only an expired one, means `lineage_free`; grace keeps the paid limits), then the usage counts
 * through `noesis_lineage_usage` (membership-checked; scan counts are 0 until the scans table exists).
 */
export async function getLineageEntitlement(
  tx: EntitlementTx,
  workspaceId: string,
  now: Date = new Date(),
): Promise<LineageEntitlement> {
  await tx.query("select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('noesis_lineage:' || $1::text))", [
    workspaceId,
  ]);

  const subs = await tx.query<SubscriptionRow>(
    `select plan, target_plan, status, current_period_end, current_end
       from public.noesis_subscriptions
      where workspace_id = $1 and product_slug = 'lineage'
      order by updated_at desc
      limit 10`,
    [workspaceId],
  );

  const paid = (r: SubscriptionRow): string | null => {
    const plan = r.plan ?? r.target_plan;
    return plan && LINEAGE_PLAN_VALUES.includes(plan) ? plan : null;
  };
  const current =
    subs.rows.find((r) => r.status === 'active' && paid(r)) ?? subs.rows.find((r) => r.status === 'grace' && paid(r));

  let plan: LineagePlanSlug = 'lineage_free';
  let status: LineageEntitlement['status'] = 'free';
  let currentPeriodEnd: string | null = null;
  if (current) {
    plan = paid(current) as LineagePlanSlug;
    status = current.status === 'grace' ? 'grace' : 'active';
    currentPeriodEnd = toIso(current.current_period_end ?? current.current_end);
  } else if (subs.rows.length > 0) {
    status = 'expired';
  }

  const usageRes = await tx.query<UsageRow>('select * from public.noesis_lineage_usage($1, $2)', [
    workspaceId,
    monthStartUtc(now).toISOString(),
  ]);
  const u = usageRes.rows[0];
  const num = (v: number | string | undefined): number => Math.max(0, Number(v ?? 0) || 0);

  return {
    plan,
    status,
    currentPeriodEnd,
    limits: getLineagePlanDefinition(plan).limits,
    usage: {
      hostedScansThisMonth: num(u?.hosted_scans_month),
      datasources: num(u?.datasource_count),
      storedScans: num(u?.stored_scan_count),
      privateReports: num(u?.private_report_count),
      members: num(u?.member_count),
    },
    hostedScansResetAt: nextMonthStartUtc(now).toISOString(),
  };
}

/**
 * Throws `PlanLimitError` (403 `plan_limit_exceeded`) when creating `increment` more of `kind` would pass the
 * plan limit: allowed while `used + increment <= limit`. Call inside the route's `withUserRls` transaction,
 * after the role check and before the insert. Returns the entitlement so the route can use `retentionDays`
 * and `maxObjectsPerScan`.
 */
export async function assertLineageLimit(
  tx: EntitlementTx,
  workspaceId: string,
  kind: LineageLimitKind,
  increment = 1,
  now: Date = new Date(),
): Promise<LineageEntitlement> {
  const ent = await getLineageEntitlement(tx, workspaceId, now);
  const { limits, usage, plan } = ent;

  let limit: number;
  let used: number;
  let resetAt: string | undefined;
  switch (kind) {
    case 'hostedScan':
      limit = limits.hostedScansPerMonth;
      used = usage.hostedScansThisMonth;
      resetAt = ent.hostedScansResetAt;
      break;
    case 'datasource':
      limit = limits.datasources;
      used = usage.datasources;
      break;
    case 'storedScan':
      limit = limits.storedScans;
      used = usage.storedScans;
      break;
    case 'privateReport':
      limit = limits.privateReports;
      used = usage.privateReports;
      break;
    case 'member':
      limit = limits.members;
      used = usage.members;
      break;
    case 'storedCompare':
      // Feature gate: any positive increment needs the feature.
      limit = limits.storedCompare ? Number.MAX_SAFE_INTEGER : 0;
      used = 0;
      break;
    case 'scanObjects':
      // `increment` is this scan's object count; there is no running total.
      limit = limits.maxObjectsPerScan;
      used = 0;
      break;
  }

  if (used + increment > limit) {
    throw new PlanLimitError({
      limit: limit === Number.MAX_SAFE_INTEGER ? 0 : limit,
      used,
      plan,
      ...(resetAt ? { resetAt } : {}),
    });
  }
  return ent;
}
