import { z } from 'zod';

/** Share / device-code API shapes. Mirrors docs/specs/lineage.md §2 and §5. */

export const REPORT_MAX_BYTES = 20_971_520;

const ReportSlug = z.string().regex(/^[A-Za-z0-9]{22}$/);

export const ReportVisibility = z.enum(['private', 'unlisted', 'public']);
export type ReportVisibility = z.infer<typeof ReportVisibility>;

export const CreateReportRequest = z.strictObject({
  title: z.string().trim().min(1).max(120),
  visibility: ReportVisibility,
  sizeBytes: z.number().int().min(1).max(REPORT_MAX_BYTES),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  schemaVersion: z.literal(1),
  objectCount: z.number().int().min(0),
});
export type CreateReportRequest = z.infer<typeof CreateReportRequest>;

export const CreateReportResponse = z.strictObject({
  id: z.uuid(),
  slug: ReportSlug,
  uploadUrl: z.url(),
  uploadToken: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type CreateReportResponse = z.infer<typeof CreateReportResponse>;

export const ReportSummary = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  visibility: ReportVisibility,
  slug: ReportSlug,
  objectCount: z.number().int().min(0),
  schemaVersion: z.literal(1),
  createdAt: z.iso.datetime({ offset: true }),
});
export type ReportSummary = z.infer<typeof ReportSummary>;

export const GetReportResponse = z.strictObject({
  report: ReportSummary,
  downloadUrl: z.url(),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type GetReportResponse = z.infer<typeof GetReportResponse>;

export const DeviceStartResponse = z.strictObject({
  deviceCode: z.string().min(1),
  userCode: z.string().min(1),
  verificationUri: z.url(),
  expiresIn: z.literal(600),
  interval: z.literal(5),
});
export type DeviceStartResponse = z.infer<typeof DeviceStartResponse>;

export const DeviceTokenResponse = z.strictObject({
  token: z.string().regex(/^nlc_[A-Za-z0-9]+$/),
  /** Masked email of the approving account (e.g. r***@g***.com), so the CLI can show who it is bound to. */
  accountEmail: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type DeviceTokenResponse = z.infer<typeof DeviceTokenResponse>;

export const DeviceStartRequest = z.strictObject({
  clientName: z.string().trim().min(1).max(64).optional(),
  clientVersion: z.string().trim().min(1).max(32).optional(),
});
export type DeviceStartRequest = z.infer<typeof DeviceStartRequest>;

export const PatchReportRequest = z
  .strictObject({
    title: z.string().trim().min(1).max(120).optional(),
    visibility: ReportVisibility.optional(),
  })
  .refine((v) => v.title !== undefined || v.visibility !== undefined, {
    message: 'Provide title or visibility.',
  });
export type PatchReportRequest = z.infer<typeof PatchReportRequest>;

/** Used by lookup, approve and deny: the code the user typed. */
export const DeviceApproveRequest = z.strictObject({ userCode: z.string().min(1).max(32) });
export type DeviceApproveRequest = z.infer<typeof DeviceApproveRequest>;

export const DeviceTokenRequest = z.strictObject({ deviceCode: z.string().min(20).max(128) });
export type DeviceTokenRequest = z.infer<typeof DeviceTokenRequest>;

/** Context shown on the approval screen. clientName/clientVersion/userAgent are device-reported. */
export const DeviceLookupResponse = z.strictObject({
  requestedAt: z.iso.datetime({ offset: true }),
  minutesAgo: z.number().int().min(0),
  country: z.string().nullable(),
  clientName: z.string().nullable(),
  clientVersion: z.string().nullable(),
  userAgent: z.string().nullable(),
});
export type DeviceLookupResponse = z.infer<typeof DeviceLookupResponse>;

export const CliTokenSummary = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  prefix: z.string(),
  scopes: z.array(z.string()),
  createdAt: z.iso.datetime({ offset: true }),
  lastUsedAt: z.iso.datetime({ offset: true }).nullable(),
  expiresAt: z.iso.datetime({ offset: true }),
  revokedAt: z.iso.datetime({ offset: true }).nullable(),
});
export type CliTokenSummary = z.infer<typeof CliTokenSummary>;

export const ListReportsResponse = z.strictObject({ reports: z.array(ReportSummary) });
export type ListReportsResponse = z.infer<typeof ListReportsResponse>;

export const ListCliTokensResponse = z.strictObject({ tokens: z.array(CliTokenSummary) });
export type ListCliTokensResponse = z.infer<typeof ListCliTokensResponse>;
