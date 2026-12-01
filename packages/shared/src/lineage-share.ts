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
  expiresAt: z.iso.datetime({ offset: true }),
});
export type DeviceTokenResponse = z.infer<typeof DeviceTokenResponse>;
