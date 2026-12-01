import { z } from 'zod';
import { ReportVisibility } from '@noesis/shared';

export const UuidParam = z.uuid();

export const PatchReportRequest = z
  .strictObject({
    title: z.string().trim().min(1).max(120).optional(),
    visibility: ReportVisibility.optional(),
  })
  .refine((v) => v.title !== undefined || v.visibility !== undefined, {
    message: 'Provide title or visibility.',
  });
export type PatchReportRequest = z.infer<typeof PatchReportRequest>;

export const DeviceApproveRequest = z.strictObject({ userCode: z.string().min(1).max(32) });
export const DeviceTokenRequest = z.strictObject({ deviceCode: z.string().min(20).max(128) });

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
