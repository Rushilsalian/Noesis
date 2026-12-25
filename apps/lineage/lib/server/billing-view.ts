import { withUserRls } from '@noesis/db/rls';
import { isNoesisMailConfigured } from '@noesis/mail';
import { getLineageEntitlement, type LineageEntitlement } from '@noesis/lineage-server';
import { isUpiConfigured, toPaymentRequestDto } from '@noesis/billing';
import type { PaymentRequestDto } from '@noesis/shared';

export interface LineageBillingView {
  entitlement: LineageEntitlement;
  requests: PaymentRequestDto[];
  upiConfigured: boolean;
  mailConfigured: boolean;
}

interface RequestRow {
  id: string;
  reference: string;
  workspace_id: string;
  user_id: string;
  product_slug: string;
  plan: string;
  period_months: number;
  amount_inr: string | number;
  status: string;
  utr: string | null;
  proof_path: string | null;
  submitted_at: Date | null;
  decided_at: Date | null;
  decided_by: string | null;
  decision_reason: string | null;
  expires_at: Date;
  created_at: Date;
}

const iso = (d: Date | null): string | null => (d ? new Date(d).toISOString() : null);

/**
 * Plan, usage and Lineage payment history for one workspace. Runs entirely as `noesis_app` under RLS:
 * members can read their workspace's subscriptions and payment requests; the usage counts come from the
 * membership-checked `noesis_lineage_usage` function.
 */
export async function loadLineageBillingView(userId: string, workspaceId: string): Promise<LineageBillingView> {
  const { entitlement, rows } = await withUserRls(userId, async (client) => {
    const entitlement = await getLineageEntitlement(client, workspaceId);
    const res = await client.query<RequestRow>(
      `select id, reference, workspace_id, user_id, product_slug, plan, period_months, amount_inr, status, utr,
              proof_path, submitted_at, decided_at, decided_by, decision_reason, expires_at, created_at
         from public.noesis_payment_requests
        where workspace_id = $1 and product_slug = 'lineage'
        order by created_at desc
        limit 20`,
      [workspaceId],
    );
    return { entitlement, rows: res.rows };
  });
  const requests = rows.map((r) =>
    toPaymentRequestDto({
      ...r,
      submitted_at: iso(r.submitted_at),
      decided_at: iso(r.decided_at),
      expires_at: new Date(r.expires_at).toISOString(),
      created_at: new Date(r.created_at).toISOString(),
    }),
  );
  return { entitlement, requests, upiConfigured: isUpiConfigured(), mailConfigured: isNoesisMailConfigured() };
}
