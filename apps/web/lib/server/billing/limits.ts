import { createHmac } from 'node:crypto';
import { getPlanDefinition, type PlanDefinition } from '@noesis/shared';
import type { Db } from '../db';

function utcMonthStartIso(nowMs?: number): string {
  const now = nowMs === undefined ? new Date() : new Date(nowMs);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)).toISOString();
}

/** Reads workspace plan from `noesis_workspaces`, defaulting safely to `free`. */
export async function getWorkspacePlan(db: Db, workspaceId: string): Promise<PlanDefinition> {
  const { data, error } = await db
    .from('noesis_workspaces')
    .select('plan')
    .eq('id', workspaceId)
    .maybeSingle();
  if (error || !data) return getPlanDefinition('free');
  return getPlanDefinition(data.plan);
}

/** Checks whether the workspace can create another dashboard under its current plan. */
export async function checkDashboardLimit(
  db: Db,
  workspaceId: string,
): Promise<{ allowed: boolean; plan: PlanDefinition; currentCount: number }> {
  const [plan, countRes] = await Promise.all([
    getWorkspacePlan(db, workspaceId),
    db
      .from('noesis_dashboards')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId),
  ]);
  const currentCount = countRes.count ?? 0;
  return {
    allowed: currentCount < plan.maxDashboards,
    plan,
    currentCount,
  };
}

/** Irreversible HMAC-SHA256 viewer fingerprint (never logs or stores raw viewer/tenant PII). */
export function hashEmbedViewer(
  workspaceId: string,
  tenantValue: string | number,
  userId?: string,
): string {
  const secret =
    process.env.NOESIS_TENANT_HASH_SECRET?.trim() ||
    process.env.NOESIS_EMBED_SIGNING_KEY?.trim() ||
    'noesis-dev-viewer-salt';
  const rawIdentity = userId !== undefined ? `${tenantValue}\0u:${userId}` : `${tenantValue}\0anon`;
  return createHmac('sha256', secret)
    .update(`${workspaceId}\0${rawIdentity}`, 'utf8')
    .digest('hex')
    .slice(0, 32);
}

/** Checks Monthly Active Viewers cap; returning monthly viewers are never blocked. */
export async function checkMonthlyViewerLimit(
  db: Db,
  workspaceId: string,
  viewerHash: string,
  nowMs?: number,
): Promise<{ allowed: boolean; alreadySeen: boolean; plan: PlanDefinition; currentMav: number }> {
  const monthStart = utcMonthStartIso(nowMs);
  const [plan, hasRes] = await Promise.all([
    getWorkspacePlan(db, workspaceId),
    db.rpc('noesis_has_month_viewer', {
      p_workspace_id: workspaceId,
      p_month_start: monthStart,
      p_viewer_hash: viewerHash,
    }),
  ]);

  if (hasRes.data === true) {
    return { allowed: true, alreadySeen: true, plan, currentMav: 0 };
  }

  const summaryRes = await db.rpc('noesis_usage_month_summary', {
    p_workspace_id: workspaceId,
    p_month_start: monthStart,
  });
  const row = Array.isArray(summaryRes.data) ? summaryRes.data[0] : summaryRes.data;
  const currentMav = Number(row?.mav_count ?? 0);

  return {
    allowed: currentMav < plan.maxMav,
    alreadySeen: false,
    plan,
    currentMav,
  };
}
