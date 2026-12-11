import { z } from 'zod';
import { REPORT_MAX_BYTES } from './lineage-share';
import { LineageDialect } from './lineage';

/** Hosted scan API shapes. Mirrors docs/specs/lineage-platform.md §3 and §5.3. */

export const SCAN_MAX_SCHEMAS = 50;
export const SCAN_CONSENT_VERSION = 1;

/** Matches the `status` check on `noesis_lineage_scans` (spec §7). Expiry deletes the row, so there is no `expired` state. */
/** `uploading`: an uploaded (`origin: 'upload'`) scan whose file has not arrived yet; never an active scan. */
export const ScanStatus = z.enum(['queued', 'reading', 'parsing', 'uploading', 'ready', 'failed']);
export const ACTIVE_SCAN_STATUSES = ['queued', 'reading', 'parsing'] as const;

export const ScanOrigin = z.enum(['hosted', 'upload']);
export type ScanOrigin = z.infer<typeof ScanOrigin>;
export type ScanStatus = z.infer<typeof ScanStatus>;

export const CreateScanRequest = z.strictObject({
  workspaceId: z.uuid(),
  datasourceId: z.uuid(),
  label: z.string().trim().min(1).max(120),
  schemas: z.array(z.string().min(1).max(128)).max(SCAN_MAX_SCHEMAS).optional(),
  consent: z.strictObject({
    hostedNotice: z.literal(true),
    version: z.literal(SCAN_CONSENT_VERSION),
  }),
});
export type CreateScanRequest = z.infer<typeof CreateScanRequest>;

export const ScanSummary = z.strictObject({
  id: z.uuid(),
  workspaceId: z.uuid(),
  /** Null for uploaded scans, or when the datasource was deleted. */
  datasourceId: z.uuid().nullable(),
  origin: ScanOrigin,
  label: z.string(),
  dialect: LineageDialect.nullable(),
  status: ScanStatus,
  objectCount: z.number().int().min(0).nullable(),
  errorCode: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  finishedAt: z.iso.datetime({ offset: true }).nullable(),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type ScanSummary = z.infer<typeof ScanSummary>;

export const ScanStepResponse = z.strictObject({
  scan: ScanSummary,
  next: z.enum(['catalog', 'parse']).nullable(),
});
export type ScanStepResponse = z.infer<typeof ScanStepResponse>;

export const GetScanResponse = z.strictObject({
  scan: ScanSummary,
  downloadUrl: z.url().optional(),
  expiresAt: z.iso.datetime({ offset: true }).optional(),
});
export type GetScanResponse = z.infer<typeof GetScanResponse>;

/** Upload a CLI-made lineage.json as a stored scan (`origin: 'upload'`); file metadata matches CreateReportRequest. */
export const ImportScanRequest = z.strictObject({
  workspaceId: z.uuid(),
  label: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().min(1).max(REPORT_MAX_BYTES),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  schemaVersion: z.literal(1),
  objectCount: z.number().int().min(0),
});
export type ImportScanRequest = z.infer<typeof ImportScanRequest>;

/** Hard cap on modules per hosted scan (spec §5.3); bigger databases use the CLI. */
export const PARSE_JOB_MAX_MODULES = 5_000;

export const ParseJobRequest = z.strictObject({
  jobId: z.uuid(),
  dialect: LineageDialect,
  catalogUrl: z.url(),
  resultUploadUrl: z.url(),
  maxModules: z.number().int().min(1).max(PARSE_JOB_MAX_MODULES),
});
export type ParseJobRequest = z.infer<typeof ParseJobRequest>;

export const ParseJobResponse = z.strictObject({
  jobId: z.uuid(),
  ok: z.boolean(),
  objectCount: z.number().int().min(0),
  /** sha256 and size of the graph the function uploaded; Node re-checks both. */
  sha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  sizeBytes: z.number().int().min(1).max(REPORT_MAX_BYTES).optional(),
  parseSummary: z.strictObject({
    ok: z.number().int().min(0),
    partial: z.number().int().min(0),
    failed: z.number().int().min(0),
  }),
  errorCode: z.enum(['parse_failed', 'parse_timeout']).optional(),
});
export type ParseJobResponse = z.infer<typeof ParseJobResponse>;

/** Body of the optional `POST /scans/:id/catalog` step; the browser repeats the schemas it sent at create. */
export const ScanCatalogRequest = z.strictObject({
  schemas: z.array(z.string().min(1).max(128)).max(SCAN_MAX_SCHEMAS).optional(),
});
export type ScanCatalogRequest = z.infer<typeof ScanCatalogRequest>;

export const PatchScanRequest = z.strictObject({ label: z.string().trim().min(1).max(120) });
export type PatchScanRequest = z.infer<typeof PatchScanRequest>;

export const ListScansResponse = z.strictObject({ scans: z.array(ScanSummary) });
export type ListScansResponse = z.infer<typeof ListScansResponse>;

/** Same upload handshake as `CreateReportResponse`, for an imported lineage.json. */
export const ImportScanResponse = z.strictObject({
  scan: ScanSummary,
  uploadUrl: z.url(),
  uploadToken: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type ImportScanResponse = z.infer<typeof ImportScanResponse>;

/** Compare of two stored scans: gated by the plan's `storedCompare`, answered with two signed URLs. */
export const CompareScansRequest = z.strictObject({
  workspaceId: z.uuid(),
  a: z.uuid(),
  b: z.uuid(),
});
export type CompareScansRequest = z.infer<typeof CompareScansRequest>;

export const CompareScansResponse = z.strictObject({
  a: GetScanResponse,
  b: GetScanResponse,
});
export type CompareScansResponse = z.infer<typeof CompareScansResponse>;

/** `error_code` values the scan routes and the stale-scan cron write. */
export const SCAN_ERROR_CODES = [
  'stale_timeout',
  'catalog_too_large',
  'datasource_deleted',
  'datasource_inactive',
  'datasource_unreachable',
  'datasource_auth_failed',
  'query_timeout',
  'parse_failed',
  'parse_timeout',
  'invalid_graph',
  'internal',
] as const;
