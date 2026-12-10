import { z } from 'zod';
import { Uuid } from './common';
import { QueryResult } from './query';

/**
 * Every plan value a workspace can hold. `atlas` and `all` (Noesis Suite) are no longer sold:
 * Atlas is a Noesis Lab research preview, granted per workspace by an operator (`pnpm atlas:grant`).
 * They stay here so existing and granted workspaces keep resolving to their limits and Atlas access.
 */
export const PlanSlug = z.enum(['free', 'starter', 'growth', 'atlas', 'all']);
export type PlanSlug = z.infer<typeof PlanSlug>;

/** Plans that can be bought today. */
export const PaidPlanSlug = z.enum(['starter', 'growth']);
export type PaidPlanSlug = z.infer<typeof PaidPlanSlug>;

export const SubscriptionStatus = z.enum(['active', 'grace', 'expired', 'cancelled']);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatus>;

export const SubscriptionSource = z.enum(['upi_manual', 'razorpay_legacy']);
export type SubscriptionSource = z.infer<typeof SubscriptionSource>;

export const PaymentRequestStatus = z.enum([
  'pending',
  'submitted',
  'approved',
  'rejected',
  'expired',
  'cancelled',
]);
export type PaymentRequestStatus = z.infer<typeof PaymentRequestStatus>;

export interface PlanDefinition {
  readonly slug: PlanSlug;
  readonly productSlug: string;
  readonly name: string;
  readonly monthlyInr: number;
  readonly maxDashboards: number;
  readonly maxMav: number;
  readonly atlasCities: number;
  readonly hideBranding: boolean;
  readonly tagline: string;
  readonly features: readonly string[];
}

export const PLAN_DEFINITIONS: Readonly<Record<PlanSlug, PlanDefinition>> = {
  free: {
    slug: 'free',
    productSlug: 'embed',
    name: 'Free',
    monthlyInr: 0,
    maxDashboards: 2,
    maxMav: 50,
    atlasCities: 0,
    hideBranding: false,
    tagline: 'Lineage CLI/viewer (open source) and Embed development sandbox.',
    features: [
      'Lineage by Noesis CLI and viewer, free and open source (Apache-2.0)',
      'Up to 2 published dashboards and 50 monthly active viewers',
      'Embed SDK under Apache-2.0 with Powered by Noesis badge',
    ],
  },
  starter: {
    slug: 'starter',
    productSlug: 'embed',
    name: 'Embed Starter',
    monthlyInr: 2999,
    maxDashboards: 10,
    maxMav: 1000,
    atlasCities: 0,
    hideBranding: true,
    tagline: 'Customer-facing dashboards with your branding for early-stage SaaS.',
    features: [
      'Up to 10 published dashboards and 1,000 monthly active viewers',
      'Your branding and colours, no “powered by” badge',
      'Server-side tenant isolation on every query',
      'Read-only connections to PostgreSQL, MySQL or SQL Server',
    ],
  },
  growth: {
    slug: 'growth',
    productSlug: 'embed',
    name: 'Embed Growth',
    monthlyInr: 9999,
    maxDashboards: 50,
    maxMav: 10000,
    atlasCities: 0,
    hideBranding: true,
    tagline: 'High-volume embedded analytics across multi-tenant production apps.',
    features: [
      'Up to 50 published dashboards and 10,000 monthly active viewers',
      'White-label embed delivery with custom themes and Indian notation',
      'Encrypted credentials and full workspace audit logs',
    ],
  },
  // Not sold: operator-granted access to the Atlas research preview (Noesis Lab).
  atlas: {
    slug: 'atlas',
    productSlug: 'atlas',
    name: 'Atlas MMR',
    monthlyInr: 4999,
    maxDashboards: 2,
    maxMav: 50,
    atlasCities: 1,
    hideBranding: false,
    tagline: 'Mumbai Metropolitan Region market maps, trends, and exports.',
    features: [
      'Full access to MMR and Bengaluru micro-markets (OpenStreetMap & data.gov.in)',
      'Amenity proximity, transit access, construction signals and HPI trends',
      'CSV and PNG exports with verified source attribution',
    ],
  },
  // Not sold: legacy Noesis Suite (Embed Growth limits plus Atlas access) for workspaces that already hold it.
  all: {
    slug: 'all',
    productSlug: 'suite',
    name: 'Noesis Suite',
    monthlyInr: 12999,
    maxDashboards: 50,
    maxMav: 10000,
    atlasCities: 1,
    hideBranding: true,
    tagline: 'Embed Growth plus Atlas MMR in one workspace subscription.',
    features: [
      'Up to 50 published dashboards and 10,000 monthly active viewers',
      'White-label embedded dashboards + full Atlas access',
      'UPI INR billing with workspace activation upon verification',
    ],
  },
};

export interface ProductPlanConfigEntry {
  readonly productSlug: string;
  readonly productName: string;
  readonly plans: readonly PlanDefinition[];
}

/**
 * Product-keyed INR plan catalog consumed by both the pricing page and payment request handlers.
 * Only plans listed here can be bought. Adding plans for a new live product requires one entry here.
 */
export const PRODUCT_PLAN_CATALOG: Readonly<Record<string, ProductPlanConfigEntry>> = {
  embed: {
    productSlug: 'embed',
    productName: 'Embed by Noesis',
    plans: [PLAN_DEFINITIONS.free, PLAN_DEFINITIONS.starter, PLAN_DEFINITIONS.growth],
  },
};

/** Display names for products whose plans are no longer sold but may still appear on past payments and subscriptions. */
export const RETIRED_PRODUCT_NAMES: Readonly<Record<string, string>> = {
  atlas: 'Atlas by Noesis',
  suite: 'Noesis Suite',
};

export function getPlanDefinition(plan: string | null | undefined): PlanDefinition {
  if (plan && plan in PLAN_DEFINITIONS) {
    return PLAN_DEFINITIONS[plan as PlanSlug];
  }
  return PLAN_DEFINITIONS.free;
}

export const PlanLimitsSchema = z.strictObject({
  maxDashboards: z.number().int().min(0),
  maxMav: z.number().int().min(0),
  atlasCities: z.number().int().min(0),
  hideBranding: z.boolean(),
});

export const BillingSubscriptionSchema = z.strictObject({
  id: Uuid,
  workspaceId: Uuid,
  productSlug: z.string(),
  plan: z.string(),
  status: SubscriptionStatus,
  source: SubscriptionSource,
  currentPeriodStart: z.iso.datetime({ offset: true }).nullable(),
  currentPeriodEnd: z.iso.datetime({ offset: true }).nullable(),
  cancelledAt: z.iso.datetime({ offset: true }).nullable(),
});
export type BillingSubscription = z.infer<typeof BillingSubscriptionSchema>;

export const UtrSchema = z
  .string()
  .trim()
  .regex(/^\d{12}$/, 'Enter the 12-digit UPI UTR / transaction ID.');

export const CreatePaymentRequestSchema = z.strictObject({
  workspaceId: Uuid,
  productSlug: z.string().regex(/^[a-z0-9-]+$/),
  plan: z.string().trim().min(1).max(64),
  periodMonths: z.number().int().min(1).max(12).default(1),
});
export type CreatePaymentRequestInput = z.infer<typeof CreatePaymentRequestSchema>;

export const PaymentRequestDtoSchema = z.strictObject({
  id: Uuid,
  reference: z.string(),
  workspaceId: Uuid,
  productSlug: z.string(),
  plan: z.string(),
  planName: z.string(),
  periodMonths: z.number().int().min(1),
  amountInr: z.number().positive(),
  status: PaymentRequestStatus,
  utr: z.string().nullable(),
  submittedAt: z.iso.datetime({ offset: true }).nullable(),
  decidedAt: z.iso.datetime({ offset: true }).nullable(),
  decisionReason: z.string().nullable(),
  expiresAt: z.iso.datetime({ offset: true }),
  createdAt: z.iso.datetime({ offset: true }),
});
export type PaymentRequestDto = z.infer<typeof PaymentRequestDtoSchema>;

export const CreatePaymentRequestResponseSchema = z.strictObject({
  request: PaymentRequestDtoSchema,
  upiUri: z.string(),
  qrSvg: z.string(),
  vpa: z.string(),
  payeeName: z.string(),
});
export type CreatePaymentRequestResponse = z.infer<typeof CreatePaymentRequestResponseSchema>;

export const BillingSummaryResponse = z.strictObject({
  workspaceId: Uuid,
  plan: PlanSlug,
  planName: z.string(),
  monthlyInr: z.number().int().min(0),
  limits: PlanLimitsSchema,
  usage: z.strictObject({
    dashboards: z.number().int().min(0),
    mav: z.number().int().min(0),
    embedQueries: z.number().int().min(0),
    cacheHitRate: z.number().min(0).max(1),
  }),
  subscription: BillingSubscriptionSchema.nullable(),
  subscriptions: z.array(BillingSubscriptionSchema),
  upiConfigured: z.boolean(),
  mailConfigured: z.boolean(),
  testPlanEnabled: z.boolean(),
  paymentRequests: z.array(PaymentRequestDtoSchema),
});
export type BillingSummaryResponse = z.infer<typeof BillingSummaryResponse>;

export const AdminDecisionRequestSchema = z.strictObject({
  requestId: Uuid,
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional(),
  actionToken: z.string().trim().min(16).max(512).optional(),
});
export type AdminDecisionRequest = z.infer<typeof AdminDecisionRequestSchema>;

export const UsageDashboardResponse = z.strictObject({
  workspaceId: Uuid,
  rangeDays: z.number().int().min(1).max(90),
  kpis: z.strictObject({
    queries30d: z.number().int().min(0),
    cacheHitPct: z.number().min(0).max(100),
    p95LatencyMs: z.number().min(0),
    mavMonth: z.number().int().min(0),
  }),
  dailyQueries: QueryResult,
  dailyMav: QueryResult,
});
export type UsageDashboardResponse = z.infer<typeof UsageDashboardResponse>;
