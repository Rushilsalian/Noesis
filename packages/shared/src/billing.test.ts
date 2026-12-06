import { describe, expect, it } from 'vitest';
import {
  BillingSummaryResponse,
  CheckoutRequest,
  EmbedDashboard,
  PLAN_DEFINITIONS,
  getPlanDefinition,
} from './index';

describe('billing contracts', () => {
  it('defines all five INR plans with valid limits', () => {
    expect(Object.keys(PLAN_DEFINITIONS).sort()).toEqual(['all', 'atlas', 'free', 'growth', 'starter']);
    expect(getPlanDefinition('free').monthlyInr).toBe(0);
    expect(getPlanDefinition('starter').hideBranding).toBe(true);
    expect(getPlanDefinition('atlas').atlasCities).toBe(1);
    expect(getPlanDefinition('unknown_plan').slug).toBe('free');
  });

  it('rejects free as a paid checkout target', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(CheckoutRequest.safeParse({ workspaceId: id, plan: 'free' }).success).toBe(false);
    expect(CheckoutRequest.safeParse({ workspaceId: id, plan: 'starter' }).success).toBe(true);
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
        billingConfigured: false,
        manualUpi: {
          enabled: true,
          upiId: 'merchant@upi',
          payeeName: 'Noesis Analytics',
          adminEmail: 'rushilsalian13@gmail.com',
          emailConfigured: true,
        },
        manualPayments: [],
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

