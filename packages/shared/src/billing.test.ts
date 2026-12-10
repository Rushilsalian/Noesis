import { describe, expect, it } from 'vitest';
import {
  BillingSummaryResponse,
  CreatePaymentRequestSchema,
  EmbedDashboard,
  PLAN_DEFINITIONS,
  PRODUCT_PLAN_CATALOG,
  PaidPlanSlug,
  UtrSchema,
  getPlanDefinition,
} from './index';

describe('billing contracts', () => {
  it('defines all five plan values but sells only the Embed plans', () => {
    expect(Object.keys(PLAN_DEFINITIONS).sort()).toEqual(['all', 'atlas', 'free', 'growth', 'starter']);
    expect(Object.keys(PRODUCT_PLAN_CATALOG).sort()).toEqual(['embed']);
    expect(PaidPlanSlug.options).toEqual(['starter', 'growth']);
    expect(getPlanDefinition('free').monthlyInr).toBe(0);
    expect(getPlanDefinition('starter').hideBranding).toBe(true);
    expect(getPlanDefinition('atlas').atlasCities).toBe(1);
    expect(getPlanDefinition('unknown_plan').slug).toBe('free');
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
