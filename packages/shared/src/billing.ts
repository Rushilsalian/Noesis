import { z } from 'zod';
import { Uuid } from './common';
import { QueryResult } from './query';

export const PlanSlug = z.enum(['free', 'starter', 'growth', 'atlas', 'all']);
export type PlanSlug = z.infer<typeof PlanSlug>;

export const PaidPlanSlug = z.enum(['starter', 'growth', 'atlas', 'all']);
export type PaidPlanSlug = z.infer<typeof PaidPlanSlug>;

export const SubscriptionStatus = z.enum([
  'created',
  'authenticated',
  'active',
  'pending',
  'halted',
  'cancelled',
  'completed',
  'expired',
]);
export type SubscriptionStatus = z.infer<typeof SubscriptionStatus>;

export interface PlanDefinition {
  readonly slug: PlanSlug;
  readonly name: string;
  readonly monthlyInr: number;
  readonly maxDashboards: number;
  readonly maxMav: number;
  readonly atlasCities: number;
  readonly hideBranding: boolean;
  readonly tagline: string;
}

export const PLAN_DEFINITIONS: Readonly<Record<PlanSlug, PlanDefinition>> = {
  free: {
    slug: 'free',
    name: 'Free',
    monthlyInr: 0,
    maxDashboards: 2,
    maxMav: 50,
    atlasCities: 0,
    hideBranding: false,
    tagline: 'Lineage CLI/viewer (open source) and Embed development sandbox.',
  },
  starter: {
    slug: 'starter',
    name: 'Embed Starter',
    monthlyInr: 2999,
    maxDashboards: 10,
    maxMav: 1000,
    atlasCities: 0,
    hideBranding: true,
    tagline: 'Customer-facing dashboards with your branding for early-stage SaaS.',
  },
  growth: {
    slug: 'growth',
    name: 'Embed Growth',
    monthlyInr: 9999,
    maxDashboards: 50,
    maxMav: 10000,
    atlasCities: 0,
    hideBranding: true,
    tagline: 'High-volume embedded analytics across multi-tenant production apps.',
  },
  atlas: {
    slug: 'atlas',
    name: 'Atlas MMR',
    monthlyInr: 4999,
    maxDashboards: 2,
    maxMav: 50,
    atlasCities: 1,
    hideBranding: false,
    tagline: 'Mumbai Metropolitan Region market maps, trends, and exports.',
  },
  all: {
    slug: 'all',
    name: 'Noesis Suite',
    monthlyInr: 12999,
    maxDashboards: 50,
    maxMav: 10000,
    atlasCities: 1,
    hideBranding: true,
    tagline: 'Embed Growth plus Noesis Atlas MMR in one workspace subscription.',
  },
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
  razorpaySubscriptionId: z.string(),
  status: SubscriptionStatus,
  targetPlan: PaidPlanSlug,
  currentStart: z.iso.datetime({ offset: true }).nullable(),
  currentEnd: z.iso.datetime({ offset: true }).nullable(),
  cancelledAt: z.iso.datetime({ offset: true }).nullable(),
});
export type BillingSubscription = z.infer<typeof BillingSubscriptionSchema>;

export const ManualPaymentStatus = z.enum(['pending', 'approved', 'rejected']);
export type ManualPaymentStatus = z.infer<typeof ManualPaymentStatus>;

export const ManualEmailStatus = z.enum(['pending', 'sent', 'skipped', 'failed']);
export type ManualEmailStatus = z.infer<typeof ManualEmailStatus>;

export const ManualUpiConfigSchema = z.strictObject({
  enabled: z.boolean(),
  upiId: z.string().nullable(),
  payeeName: z.string(),
  adminEmail: z.string().email(),
  emailConfigured: z.boolean(),
});
export type ManualUpiConfig = z.infer<typeof ManualUpiConfigSchema>;

export const ManualPaymentSubmissionSchema = z.strictObject({
  id: Uuid,
  workspaceId: Uuid,
  targetPlan: PaidPlanSlug,
  amountInr: z.number().int().min(1),
  utrReference: z.string(),
  proofFilename: z.string(),
  status: ManualPaymentStatus,
  reviewerNote: z.string().nullable(),
  reviewedAt: z.iso.datetime({ offset: true }).nullable(),
  reviewedEmailStatus: ManualEmailStatus,
  createdAt: z.iso.datetime({ offset: true }),
});
export type ManualPaymentSubmission = z.infer<typeof ManualPaymentSubmissionSchema>;

export const ManualUpiQrResponse = z.strictObject({
  plan: PaidPlanSlug,
  planName: z.string(),
  amountInr: z.number().int().min(1),
  upiId: z.string(),
  payeeName: z.string(),
  upiUri: z.string(),
  qrSvg: z.string(),
  adminEmail: z.string().email(),
});
export type ManualUpiQrResponse = z.infer<typeof ManualUpiQrResponse>;

export const ManualPaymentFieldsSchema = z.strictObject({
  workspaceId: Uuid,
  plan: PaidPlanSlug,
  utrReference: z
    .string()
    .trim()
    .min(6, 'UTR / UPI reference must be at least 6 characters.')
    .max(64, 'UTR / UPI reference must be at most 64 characters.')
    .regex(/^[A-Za-z0-9._-]+$/, 'UTR / UPI reference must use letters, digits, ., _, or -.'),
});
export type ManualPaymentFields = z.infer<typeof ManualPaymentFieldsSchema>;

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
  billingConfigured: z.boolean(),
  manualUpi: ManualUpiConfigSchema,
  manualPayments: z.array(ManualPaymentSubmissionSchema),
});
export type BillingSummaryResponse = z.infer<typeof BillingSummaryResponse>;

export const CheckoutRequest = z.strictObject({
  workspaceId: Uuid,
  plan: PaidPlanSlug,
});
export type CheckoutRequest = z.infer<typeof CheckoutRequest>;

export const CheckoutResponse = z.strictObject({
  subscriptionId: z.string(),
  shortUrl: z.string().url().nullable(),
  keyId: z.string(),
  plan: PaidPlanSlug,
});
export type CheckoutResponse = z.infer<typeof CheckoutResponse>;

export const CancelSubscriptionRequest = z.strictObject({
  workspaceId: Uuid,
});
export type CancelSubscriptionRequest = z.infer<typeof CancelSubscriptionRequest>;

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

