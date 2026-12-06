import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { PaidPlanSlug } from '@noesis/shared';

export interface RazorpayCheckoutConfig {
  keyId: string;
  keySecret: string;
  planIds: Record<PaidPlanSlug, string | null>;
}

export interface RazorpaySubscriptionResult {
  id: string;
  shortUrl: string | null;
  status: string;
  currentStart: string | null;
  currentEnd: string | null;
}

const PLAN_ENV_KEYS: Readonly<Record<PaidPlanSlug, string>> = {
  starter: 'RAZORPAY_PLAN_STARTER_ID',
  growth: 'RAZORPAY_PLAN_GROWTH_ID',
  atlas: 'RAZORPAY_PLAN_ATLAS_ID',
  all: 'RAZORPAY_PLAN_ALL_ID',
};

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

/** Reads Razorpay checkout credentials; returns null when any core secret is absent. */
export function getRazorpayCheckoutConfig(): RazorpayCheckoutConfig | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() ?? '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? '';
  if (!keyId || !keySecret) return null;

  return {
    keyId,
    keySecret,
    planIds: {
      starter: process.env[PLAN_ENV_KEYS.starter]?.trim() || null,
      growth: process.env[PLAN_ENV_KEYS.growth]?.trim() || null,
      atlas: process.env[PLAN_ENV_KEYS.atlas]?.trim() || null,
      all: process.env[PLAN_ENV_KEYS.all]?.trim() || null,
    },
  };
}

/** True when checkout credentials and at least one plan ID are present. */
export function isBillingConfigured(): boolean {
  const cfg = getRazorpayCheckoutConfig();
  if (!cfg) return false;
  return Object.values(cfg.planIds).some((v) => Boolean(v));
}

/** Resolves the configured Razorpay plan ID for a paid tier, or null if unset. */
export function getRazorpayPlanId(cfg: RazorpayCheckoutConfig, plan: PaidPlanSlug): string | null {
  return cfg.planIds[plan];
}

/** Reads `RAZORPAY_WEBHOOK_SECRET`; returns null when unset so webhooks fail closed. */
export function getRazorpayWebhookSecret(): string | null {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? '';
  return secret || null;
}

/** Constant-time HMAC-SHA256 verification for Razorpay webhook payloads. */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = createHmac('sha256', webhookSecret).update(rawBody, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return timingSafeEqual(expectedBuf, receivedBuf);
}

/** Lowercase SHA-256 hex digest for webhook idempotency ledger rows. */
export function sha256Hex(rawBody: string): string {
  return createHash('sha256').update(rawBody, 'utf8').digest('hex');
}

function unixToIso(seconds: unknown): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return null;
  return new Date(seconds * 1000).toISOString();
}

function basicAuthHeader(keyId: string, keySecret: string): string {
  const token = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
  return `Basic ${token}`;
}

async function parseRazorpaySubscription(response: Response): Promise<RazorpaySubscriptionResult> {
  if (!response.ok) {
    throw new Error(`Razorpay API error: ${response.status}`);
  }
  const json = (await response.json()) as Record<string, unknown>;
  const id = typeof json.id === 'string' ? json.id : '';
  if (!id) throw new Error('Razorpay API response missing subscription id');
  return {
    id,
    shortUrl: typeof json.short_url === 'string' ? json.short_url : null,
    status: typeof json.status === 'string' ? json.status : 'created',
    currentStart: unixToIso(json.current_start),
    currentEnd: unixToIso(json.current_end),
  };
}

/** Creates a recurring Razorpay subscription for a workspace checkout session. */
export async function createRazorpaySubscription(
  cfg: RazorpayCheckoutConfig,
  args: { workspaceId: string; plan: PaidPlanSlug; planId: string },
  fetchImpl: typeof fetch = fetch,
): Promise<RazorpaySubscriptionResult> {
  const res = await fetchImpl(`${RAZORPAY_API_BASE}/subscriptions`, {
    method: 'POST',
    headers: {
      Authorization: basicAuthHeader(cfg.keyId, cfg.keySecret),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      plan_id: args.planId,
      total_count: 120,
      quantity: 1,
      customer_notify: 1,
      notes: {
        workspace_id: args.workspaceId,
        plan: args.plan,
      },
    }),
  });
  return parseRazorpaySubscription(res);
}

/** Cancels an active Razorpay subscription at the end of the current billing cycle. */
export async function cancelRazorpaySubscription(
  cfg: RazorpayCheckoutConfig,
  razorpaySubscriptionId: string,
  cancelAtCycleEnd = true,
  fetchImpl: typeof fetch = fetch,
): Promise<RazorpaySubscriptionResult> {
  const res = await fetchImpl(
    `${RAZORPAY_API_BASE}/subscriptions/${encodeURIComponent(razorpaySubscriptionId)}/cancel`,
    {
      method: 'POST',
      headers: {
        Authorization: basicAuthHeader(cfg.keyId, cfg.keySecret),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0 }),
    },
  );
  return parseRazorpaySubscription(res);
}

