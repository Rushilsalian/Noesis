/**
 * Operator script: set a workspace plan (Atlas entitlement) and write an audit row.
 *   pnpm atlas:grant --workspace <uuid> --plan atlas|all|free
 * Service role. Audit: noesis_audit_log action `workspace.plan_change`, metadata {from, to, via}.
 * The audit row is written first, then the plan is changed, so a plan change is never unaudited.
 */
import { z } from 'zod';
import { arg, fail, loadAtlasEnv } from './_shared';

const Args = z.object({ workspace: z.uuid(), plan: z.enum(['atlas', 'all', 'free']) });

async function main(): Promise<void> {
  const parsed = Args.safeParse({ workspace: arg('workspace'), plan: arg('plan') });
  if (!parsed.success) fail('Usage: atlas:grant --workspace <uuid> --plan atlas|all|free');
  const { workspace, plan } = parsed.data;

  loadAtlasEnv();
  const { createIngestDb } = await import('../lib/ingest/db');
  const db = createIngestDb();

  const cur = await db.from('noesis_workspaces').select('id, plan').eq('id', workspace).maybeSingle();
  if (cur.error) fail('Could not read the workspace.');
  const row = cur.data as { id: string; plan: string } | null;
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
    metadata: { from: row.plan, to: plan, via: 'atlas:grant' },
  });
  if (audit.error) fail('Audit insert failed; plan not changed.');

  const upd = await db.from('noesis_workspaces').update({ plan }).eq('id', workspace);
  if (upd.error) fail('Plan update failed after the audit row was written; check noesis_audit_log.', 2);
  console.log(`workspace ${workspace}: plan ${row.plan} -> ${plan} (audited)`);
}

main().catch((err: unknown) => {
  console.error(`grant failed: ${err instanceof Error ? err.name : 'error'}`);
  process.exit(1);
});
