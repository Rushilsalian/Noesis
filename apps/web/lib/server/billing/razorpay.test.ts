import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cancelRazorpaySubscription,
  createRazorpaySubscription,
  getRazorpayCheckoutConfig,
  getRazorpayPlanId,
  verifyRazorpayWebhookSignature,
} from './razorpay';

describe('razorpay helpers', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns null checkout config when keys are missing', () => {
    vi.stubEnv('RAZORPAY_KEY_ID', '');
    vi.stubEnv('RAZORPAY_KEY_SECRET', '');
    expect(getRazorpayCheckoutConfig()).toBeNull();
  });

  it('reads configured keys and plan ids', () => {
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_123');
    vi.stubEnv('RAZORPAY_KEY_SECRET', 'secret_xyz');
    vi.stubEnv('RAZORPAY_PLAN_STARTER_ID', 'plan_starter_1');
    const cfg = getRazorpayCheckoutConfig();
    expect(cfg).not.toBeNull();
    expect(getRazorpayPlanId(cfg!, 'starter')).toBe('plan_starter_1');
    expect(getRazorpayPlanId(cfg!, 'growth')).toBeNull();
  });

  it('verifies valid HMAC-SHA256 webhook signatures and rejects tampered payloads', () => {
    const secret = 'whsec_test_secret_value';
    const raw = JSON.stringify({ event: 'subscription.activated', payload: { subscription: { entity: { id: 'sub_1' } } } });
    const sig = createHmac('sha256', secret).update(raw, 'utf8').digest('hex');

    expect(verifyRazorpayWebhookSignature(raw, sig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(raw + ' ', sig, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(raw, 'deadbeef', secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(raw, null, secret)).toBe(false);
  });

  it('calls Razorpay REST endpoints for create and cancel', async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id: 'sub_abc', short_url: 'https://rzp.io/i/sub_abc', status: 'created' }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id: 'sub_abc', status: 'active', current_end: 1800000000 }),
          { status: 200 },
        ),
      );

    const cfg = {
      keyId: 'rzp_test_1',
      keySecret: 'sec_1',
      planIds: { starter: 'plan_s', growth: null, atlas: null, all: null },
    };
    const created = await createRazorpaySubscription(
      cfg,
      { workspaceId: 'ws_1', plan: 'starter', planId: 'plan_s' },
      mockFetch,
    );
    expect(created.id).toBe('sub_abc');
    expect(created.shortUrl).toBe('https://rzp.io/i/sub_abc');

    const cancelled = await cancelRazorpaySubscription(cfg, 'sub_abc', true, mockFetch);
    expect(cancelled.status).toBe('active');
    expect(cancelled.currentEnd).toBe(new Date(1800000000 * 1000).toISOString());
  });
});

