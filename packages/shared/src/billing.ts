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

/** What every sellable plan, for any product, must carry. Payment rows store only `plan`, so names and slugs stay unique across the catalog. */
export interface SellablePlan {
  readonly slug: string;
  readonly productSlug: string;
  readonly name: string;
  readonly monthlyInr: number;
  readonly tagline: string;
  readonly features: readonly string[];
}

export interface PlanDefinition extends SellablePlan {
  readonly slug: PlanSlug;
  readonly maxDashboards: number;
  readonly maxMav: number;
  readonly atlasCities: number;
  readonly hideBranding: boolean;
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
    tagline: 'Embed development sandbox. The Lineage CLI is free and open source.',
    features: [
      'The Lineage by Noesis CLI is free and open source (Apache-2.0); hosted Lineage plans are separate',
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
  readonly plans: readonly SellablePlan[];
}

// ---------------------------------------------------------------------------
// Lineage by Noesis plans (docs/specs/lineage-platform.md section 6).
// Stored as `noesis_subscriptions(workspace_id, 'lineage')`; they never touch `noesis_workspaces.plan`.
// ---------------------------------------------------------------------------

export const LineagePlanSlug = z.enum(['lineage_free', 'lineage_pro', 'lineage_team']);
export type LineagePlanSlug = z.infer<typeof LineagePlanSlug>;

export const LineagePlanLimits = z.strictObject({
  /** Hosted scans per UTC calendar month. */
  hostedScansPerMonth: z.number().int().min(0),
  /** Non-demo datasources in the workspace. */
  datasources: z.number().int().min(0),
  /** Stored scans (hosted plus imported). */
  storedScans: z.number().int().min(0),
  retentionDays: z.number().int().min(1),
  /** Workspace-scoped private reports that members can view. */
  privateReports: z.number().int().min(0),
  /** Hosted scan object cap. */
  maxObjectsPerScan: z.number().int().min(0),
  /** Members allowed to use the gated features. */
  members: z.number().int().min(1),
  storedCompare: z.boolean(),
});
export type LineagePlanLimits = z.infer<typeof LineagePlanLimits>;

export interface LineagePlanDefinition extends SellablePlan {
  readonly slug: LineagePlanSlug;
  readonly productSlug: 'lineage';
  readonly limits: LineagePlanLimits;
}

/**
 * PROPOSED prices (INR per month): the founder confirms them before M8 ships. Limits are the section 6 table.
 * The CLI, MCP server and VS Code extension are free and open source regardless of plan.
 */
export const LINEAGE_PLAN_DEFINITIONS: Readonly<Record<LineagePlanSlug, LineagePlanDefinition>> = {
  lineage_free: {
    slug: 'lineage_free',
    productSlug: 'lineage',
    name: 'Lineage Free',
    monthlyInr: 0,
    tagline: 'Try hosted scans on one datasource. Local files and the CLI are always free.',
    features: [
      '3 hosted scans a month and 5 stored scans, kept 14 days',
      '1 datasource and 1 member using hosted features',
      'Scans up to 2,000 objects',
    ],
    limits: {
      hostedScansPerMonth: 3,
      datasources: 1,
      storedScans: 5,
      retentionDays: 14,
      privateReports: 0,
      maxObjectsPerScan: 2000,
      members: 1,
      storedCompare: false,
    },
  },
  lineage_pro: {
    slug: 'lineage_pro',
    productSlug: 'lineage',
    name: 'Lineage Pro',
    monthlyInr: 1499,
    tagline: 'Scheduled-style hosted scans and history for a small data team.',
    features: [
      '50 hosted scans a month and 100 stored scans, kept 180 days',
      '5 datasources and 3 members',
      'Compare stored scans and 25 private workspace reports',
      'Scans up to 20,000 objects',
    ],
    limits: {
      hostedScansPerMonth: 50,
      datasources: 5,
      storedScans: 100,
      retentionDays: 180,
      privateReports: 25,
      maxObjectsPerScan: 20000,
      members: 3,
      storedCompare: true,
    },
  },
  lineage_team: {
    slug: 'lineage_team',
    productSlug: 'lineage',
    name: 'Lineage Team',
    monthlyInr: 4999,
    tagline: 'Shared lineage history across a larger team and many databases.',
    features: [
      '200 hosted scans a month and 500 stored scans, kept 365 days',
      '20 datasources and 15 members',
      'Compare stored scans and 200 private workspace reports',
      'Scans up to 20,000 objects',
    ],
    limits: {
      hostedScansPerMonth: 200,
      datasources: 20,
      storedScans: 500,
      retentionDays: 365,
      privateReports: 200,
      maxObjectsPerScan: 20000,
      members: 15,
      storedCompare: true,
    },
  },
};

export function getLineagePlanDefinition(plan: string | null | undefined): LineagePlanDefinition {
  if (plan && plan in LINEAGE_PLAN_DEFINITIONS) {
    return LINEAGE_PLAN_DEFINITIONS[plan as LineagePlanSlug];
  }
  return LINEAGE_PLAN_DEFINITIONS.lineage_free;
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
  // The free plan is listed for display but cannot be bought (its amount is 0).
  lineage: {
    productSlug: 'lineage',
    productName: 'Lineage by Noesis',
    plans: [
      LINEAGE_PLAN_DEFINITIONS.lineage_free,
      LINEAGE_PLAN_DEFINITIONS.lineage_pro,
      LINEAGE_PLAN_DEFINITIONS.lineage_team,
    ],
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

export const LineageSubscriptionState = z.enum(['free', 'active', 'grace', 'expired']);
export type LineageSubscriptionState = z.infer<typeof LineageSubscriptionState>;

/**
 * Workspace Lineage plan, limits and usage. `plan` is the effective plan (free when there is no active or
 * grace subscription); `status` is `expired` when the latest paid subscription lapsed. Display only: the
 * server enforces limits.
 */
export const LineageBillingSummary = z.strictObject({
  plan: LineagePlanSlug,
  status: LineageSubscriptionState,
  currentPeriodEnd: z.iso.datetime({ offset: true }).nullable(),
  limits: LineagePlanLimits,
  usage: z.strictObject({
    hostedScansThisMonth: z.number().int().min(0),
    datasources: z.number().int().min(0),
    storedScans: z.number().int().min(0),
    privateReports: z.number().int().min(0),
    members: z.number().int().min(0),
  }),
  /** Start of the next UTC month, when `hostedScansThisMonth` resets. */
  hostedScansResetAt: z.iso.datetime({ offset: true }),
});
export type LineageBillingSummary = z.infer<typeof LineageBillingSummary>;

/** Extra fields on a `plan_limit_exceeded` (403) response body, next to the standard error envelope. */
export const PlanLimitInfo = z.strictObject({
  limit: z.number().int().min(0),
  used: z.number().int().min(0),
  plan: LineagePlanSlug,
  resetAt: z.iso.datetime({ offset: true }).optional(),
});
export type PlanLimitInfo = z.infer<typeof PlanLimitInfo>;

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
