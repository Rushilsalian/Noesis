import {
  PLAN_DEFINITIONS,
  PRODUCT_PLAN_CATALOG,
  RETIRED_PRODUCT_NAMES,
  type PlanDefinition,
  type ProductPlanConfigEntry,
} from '@noesis/shared';

export interface ResolvedServerPlan {
  readonly productSlug: string;
  readonly productName: string;
  readonly plan: string;
  readonly planName: string;
  readonly monthlyInr: number;
  readonly maxDashboards: number;
  readonly maxMav: number;
  readonly atlasCities: number;
  readonly hideBranding: boolean;
  readonly isTestPlan: boolean;
}

const TEST_1INR_PLAN: ResolvedServerPlan = {
  productSlug: 'embed',
  productName: 'Embed by Noesis',
  plan: 'test_1inr',
  planName: 'Verification Test (₹1)',
  monthlyInr: 1,
  maxDashboards: 10,
  maxMav: 1000,
  atlasCities: 0,
  hideBranding: true,
  isTestPlan: true,
};

export function isTestPlanEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NOESIS_ENABLE_TEST_PLAN?.trim() === '1';
}

export function listProductPlanCatalog(): readonly ProductPlanConfigEntry[] {
  return Object.values(PRODUCT_PLAN_CATALOG);
}

/**
 * Resolves a billable plan strictly from server-side config keyed by `productSlug`.
 * Returns `null` for free, unknown, Noesis Lab, or retired products (Atlas, Noesis Suite).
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
    maxDashboards: match.maxDashboards,
    maxMav: match.maxMav,
    atlasCities: match.atlasCities,
    hideBranding: match.hideBranding,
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

export function planDefinitionForName(plan: string): PlanDefinition {
  if (plan in PLAN_DEFINITIONS) {
    return PLAN_DEFINITIONS[plan as keyof typeof PLAN_DEFINITIONS];
  }
  return PLAN_DEFINITIONS.free;
}

