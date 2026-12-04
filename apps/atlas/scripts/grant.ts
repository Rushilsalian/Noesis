/**
 * Operator script: set a workspace plan (Atlas entitlement) and write an audit row.
 *   pnpm atlas:grant --workspace <uuid> --plan atlas|all|free --operator <name>
 * Service role. Audit: noesis_audit_log action `workspace.plan_change`, metadata {from, to, via, operator}.
 * The audit row is written first, then the plan is changed, so a plan change is never unaudited.
 */
import { z } from 'zod';
import { arg, fail, loadAtlasEnv } from './_shared';

const Args = z.object({
  workspace: z.uuid(),
  plan: z.enum(['atlas', 'all', 'free']),
  operator: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 ._@-]{0,63}$/),
});

async function main(): Promise<void> {
  const parsed = Args.safeParse({ workspace: arg('workspace'), plan: arg('plan'), operator: arg('operator') });
  if (!parsed.success) fail('Usage: atlas:grant --workspace <uuid> --plan atlas|all|free --operator <name>');
  const { workspace, plan, operator } = parsed.data;

  loadAtlasEnv();
  const { createIngestDb } = await import('../lib/ingest/db');
  const db = createIngestDb();

  const cur = await db.from('noesis_workspaces').select('id, plan').eq('id', workspace).maybeSingle();
  if (cur.error) fail('Could not read the workspace.');
  const row = cur.data;
  if (!row) fail('Workspace not found.');
  if (row.plan === plan) {
    console.log(`workspace already on plan "${plan}"; nothing changed`);
    return;
  }

  const audit = await db.from('noesis_audit_log').insert({
    workspace_id: workspace,
    actor_id: null,
    action: 'workspace.plan_change',
    target_type: 'workspace',
    target_id: workspace,
    metadata: { from: row.plan, to: plan, via: 'atlas:grant', operator },
  });
  if (audit.error) fail('Audit insert failed; plan not changed.');

  // Conditional on the plan we audited, so a concurrent change is not silently overwritten.
  const upd = await db.from('noesis_workspaces').update({ plan }).eq('id', workspace).eq('plan', row.plan).select('id');
  if (upd.error) fail('Plan update failed after the audit row was written; check noesis_audit_log.', 2);
  if (!upd.data || upd.data.length !== 1) {
    fail('Plan changed concurrently (or no row matched); plan not updated. An audit row was written: check noesis_audit_log.', 2);
  }
  console.log(`workspace ${workspace}: plan ${row.plan} -> ${plan} (audited)`);
}

main().catch((err: unknown) => {
  console.error(`grant failed: ${err instanceof Error ? err.name : 'error'}`);
  process.exit(1);
});
