import { describe, expect, it } from 'vitest';
import {
  BillingSummaryResponse,
  CreatePaymentRequestSchema,
  EmbedDashboard,
  LINEAGE_PLAN_DEFINITIONS,
  LineageBillingSummary,
  LineagePlanLimits,
  LineagePlanSlug,
  PLAN_DEFINITIONS,
  PRODUCT_PLAN_CATALOG,
  PaidPlanSlug,
  UtrSchema,
  getLineagePlanDefinition,
  getPlanDefinition,
} from './index';

describe('billing contracts', () => {
  it('defines all five plan values but sells only the Embed and Lineage plans', () => {
    expect(Object.keys(PLAN_DEFINITIONS).sort()).toEqual(['all', 'atlas', 'free', 'growth', 'starter']);
    expect(Object.keys(PRODUCT_PLAN_CATALOG).sort()).toEqual(['embed', 'lineage']);
    expect(PaidPlanSlug.options).toEqual(['starter', 'growth']);
    expect(getPlanDefinition('free').monthlyInr).toBe(0);
    expect(getPlanDefinition('starter').hideBranding).toBe(true);
    expect(getPlanDefinition('atlas').atlasCities).toBe(1);
    expect(getPlanDefinition('unknown_plan').slug).toBe('free');
  });

  it('keeps plan slugs and names unique across the catalog', () => {
    const plans = Object.values(PRODUCT_PLAN_CATALOG).flatMap((e) => e.plans);
    expect(new Set(plans.map((p) => p.slug)).size).toBe(plans.length);
    expect(new Set(plans.map((p) => p.name)).size).toBe(plans.length);
    expect(PRODUCT_PLAN_CATALOG.lineage?.plans.every((p) => p.productSlug === 'lineage')).toBe(true);
    // Embed plans keep their own product and the Lineage app is no longer called free.
    expect(PRODUCT_PLAN_CATALOG.embed?.plans.map((p) => p.slug)).toEqual(['free', 'starter', 'growth']);
    expect(PLAN_DEFINITIONS.free.features.join(' ')).not.toMatch(/viewer, free/);
  });

  it('defines the Lineage plan table with strict limits', () => {
    for (const def of Object.values(LINEAGE_PLAN_DEFINITIONS)) {
      expect(LineagePlanLimits.safeParse(def.limits).success).toBe(true);
    }
    expect(LineagePlanLimits.safeParse({ ...LINEAGE_PLAN_DEFINITIONS.lineage_pro.limits, extra: 1 }).success).toBe(false);
    expect(LineagePlanSlug.options).toEqual(['lineage_free', 'lineage_pro', 'lineage_team']);
    expect(LINEAGE_PLAN_DEFINITIONS.lineage_free.monthlyInr).toBe(0);
    expect(LINEAGE_PLAN_DEFINITIONS.lineage_pro.monthlyInr).toBe(1499);
    expect(LINEAGE_PLAN_DEFINITIONS.lineage_team.monthlyInr).toBe(4999);
    expect(LINEAGE_PLAN_DEFINITIONS.lineage_free.limits.hostedScansPerMonth).toBe(3);
    expect(LINEAGE_PLAN_DEFINITIONS.lineage_team.limits.members).toBe(15);
    expect(getLineagePlanDefinition('nope').slug).toBe('lineage_free');
  });

  it('validates LineageBillingSummary', () => {
    const ok = {
      plan: 'lineage_pro',
      status: 'active',
      currentPeriodEnd: '2027-01-10T00:00:00.000Z',
      limits: LINEAGE_PLAN_DEFINITIONS.lineage_pro.limits,
      usage: { hostedScansThisMonth: 1, datasources: 2, storedScans: 3, privateReports: 0, members: 1 },
      hostedScansResetAt: '2027-01-01T00:00:00.000Z',
    };
    expect(LineageBillingSummary.safeParse(ok).success).toBe(true);
    expect(LineageBillingSummary.safeParse({ ...ok, plan: 'starter' }).success).toBe(false);
  });

  it('validates 12-digit UTRs and payment request creation payloads', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(UtrSchema.safeParse('412345678901').success).toBe(true);
    expect(UtrSchema.safeParse('12345').success).toBe(false);
    expect(UtrSchema.safeParse('41234567890a').success).toBe(false);
    expect(
      CreatePaymentRequestSchema.safeParse({
        workspaceId: id,
        productSlug: 'embed',
        plan: 'starter',
        periodMonths: 1,
      }).success,
    ).toBe(true);
    // Reject extra client-supplied price fields
    expect(
      CreatePaymentRequestSchema.safeParse({
        workspaceId: id,
        productSlug: 'embed',
        plan: 'starter',
        amountInr: 1,
      }).success,
    ).toBe(false);
  });

  it('validates BillingSummaryResponse and optional EmbedDashboard.showBranding', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(
      BillingSummaryResponse.safeParse({
        workspaceId: id,
        plan: 'free',
        planName: 'Free',
        monthlyInr: 0,
        limits: { maxDashboards: 2, maxMav: 50, atlasCities: 0, hideBranding: false },
        usage: { dashboards: 1, mav: 5, embedQueries: 42, cacheHitRate: 0.75 },
        subscription: null,
        subscriptions: [],
        upiConfigured: true,
        mailConfigured: true,
        testPlanEnabled: false,
        paymentRequests: [],
      }).success,
    ).toBe(true);

    expect(
      EmbedDashboard.safeParse({
        id,
        name: 'Sales',
        publishedVersion: 1,
        filters: [],
        charts: [],
        prefetched: {},
        showBranding: false,
      }).success,
    ).toBe(true);
  });
});
