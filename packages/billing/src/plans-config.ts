import {
  LINEAGE_PLAN_DEFINITIONS,
  PLAN_DEFINITIONS,
  PRODUCT_PLAN_CATALOG,
  RETIRED_PRODUCT_NAMES,
  type LineagePlanSlug,
  type PlanSlug,
  type ProductPlanConfigEntry,
  type SellablePlan,
} from '@noesis/shared';

export interface ResolvedServerPlan {
  readonly productSlug: string;
  readonly productName: string;
  readonly plan: string;
  readonly planName: string;
  readonly monthlyInr: number;
  readonly isTestPlan: boolean;
}

const TEST_1INR_PLAN: ResolvedServerPlan = {
  productSlug: 'embed',
  productName: 'Embed by Noesis',
  plan: 'test_1inr',
  planName: 'Verification Test (₹1)',
  monthlyInr: 1,
  isTestPlan: true,
};

export function isTestPlanEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NOESIS_ENABLE_TEST_PLAN?.trim() === '1';
}

export function listProductPlanCatalog(): readonly ProductPlanConfigEntry[] {
  return Object.values(PRODUCT_PLAN_CATALOG);
}

/**
 * Resolves a billable plan strictly from server-side config keyed by `productSlug`. The amount always comes
 * from the catalog, never from the client. Returns `null` for free, unknown, Noesis Lab, or retired
 * products (Atlas, Noesis Suite).
 */
export function resolveServerPlan(
  productSlug: string,
  plan: string,
  env: Record<string, string | undefined> = process.env,
): ResolvedServerPlan | null {
  const slug = productSlug.trim().toLowerCase();
  const planKey = plan.trim().toLowerCase();

  if (planKey === 'test_1inr') {
    if (!isTestPlanEnabled(env)) return null;
    return slug === 'embed' ? TEST_1INR_PLAN : null;
  }

  const entry = PRODUCT_PLAN_CATALOG[slug];
  if (!entry) return null;
  const match = entry.plans.find((p) => p.slug === planKey);
  if (!match || match.monthlyInr <= 0) return null;

  return {
    productSlug: entry.productSlug,
    productName: entry.productName,
    plan: match.slug,
    planName: match.name,
    monthlyInr: match.monthlyInr,
    isTestPlan: false,
  };
}

export function resolveProductName(productSlug: string): string {
  if (productSlug in PRODUCT_PLAN_CATALOG) {
    return PRODUCT_PLAN_CATALOG[productSlug]!.productName;
  }
  if (productSlug in RETIRED_PRODUCT_NAMES) {
    return RETIRED_PRODUCT_NAMES[productSlug]!;
  }
  return productSlug.charAt(0).toUpperCase() + productSlug.slice(1);
}

/** Resolves any catalog plan value (Embed, Atlas, Suite or Lineage) to its display definition; unknown values fall back to the Embed free plan. */
export function planDefinitionForName(plan: string): SellablePlan {
  if (plan in PLAN_DEFINITIONS) {
    return PLAN_DEFINITIONS[plan as PlanSlug];
  }
  if (plan in LINEAGE_PLAN_DEFINITIONS) {
    return LINEAGE_PLAN_DEFINITIONS[plan as LineagePlanSlug];
  }
  return PLAN_DEFINITIONS.free;
}

/**
 * `noesis_workspaces.plan` holds only the Embed, Atlas and Suite plan. Lineage subscriptions never change it.
 * Mirrors the guard in `noesis_decide_payment_request`.
 */
export function affectsWorkspacePlan(productSlug: string, plan: string): boolean {
  if (productSlug === 'lineage') return false;
  return plan in PLAN_DEFINITIONS && plan !== 'free';
}
