import { z } from 'zod';
import { Uuid } from './common';
import { DashboardFilterValues } from './query';

export const ScheduleCadence = z.enum(['daily', 'weekly', 'monthly']);
export type ScheduleCadence = z.infer<typeof ScheduleCadence>;

export const ScheduleStatus = z.enum(['sent', 'skipped', 'failed']);
export type ScheduleStatus = z.infer<typeof ScheduleStatus>;

export const DeliveryStatus = z.enum(['sent', 'failed', 'unconfigured']);
export type DeliveryStatus = z.infer<typeof DeliveryStatus>;

const EmailList = z.array(z.string().trim().email()).min(1).max(20);

export const CreateReportScheduleRequest = z
  .strictObject({
    name: z.string().trim().min(1).max(120),
    cadence: ScheduleCadence,
    hourUtc: z.number().int().min(0).max(23).default(8),
    dayOfWeek: z.number().int().min(0).max(6).nullable().default(null),
    dayOfMonth: z.number().int().min(1).max(28).nullable().default(null),
    tenantValue: z.string().trim().min(1).max(200),
    filterValues: DashboardFilterValues.default({}),
    recipients: EmailList,
    includePdf: z.boolean().default(true),
    enabled: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    if (v.cadence === 'weekly' && v.dayOfWeek === null) {
      ctx.addIssue({ code: 'custom', path: ['dayOfWeek'], message: 'Select a day of week for weekly reports.' });
    }
    if (v.cadence === 'monthly' && v.dayOfMonth === null) {
      ctx.addIssue({ code: 'custom', path: ['dayOfMonth'], message: 'Select a day of month (1-28) for monthly reports.' });
    }
  });
export type CreateReportScheduleRequest = z.infer<typeof CreateReportScheduleRequest>;

export const UpdateReportScheduleRequest = z.strictObject({
  name: z.string().trim().min(1).max(120).optional(),
  cadence: ScheduleCadence.optional(),
  hourUtc: z.number().int().min(0).max(23).optional(),
  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(28).nullable().optional(),
  tenantValue: z.string().trim().min(1).max(200).optional(),
  filterValues: DashboardFilterValues.optional(),
  recipients: EmailList.optional(),
  includePdf: z.boolean().optional(),
  enabled: z.boolean().optional(),
});
export type UpdateReportScheduleRequest = z.infer<typeof UpdateReportScheduleRequest>;

export const ReportSchedule = z.strictObject({
  id: Uuid,
  workspaceId: Uuid,
  dashboardId: Uuid,
  name: z.string(),
  cadence: ScheduleCadence,
  hourUtc: z.number().int().min(0).max(23),
  dayOfWeek: z.number().int().min(0).max(6).nullable(),
  dayOfMonth: z.number().int().min(1).max(28).nullable(),
  tenantValue: z.string(),
  filterValues: DashboardFilterValues,
  recipients: z.array(z.string()),
  includePdf: z.boolean(),
  enabled: z.boolean(),
  nextRunAt: z.iso.datetime({ offset: true }),
  lastRunAt: z.iso.datetime({ offset: true }).nullable(),
  lastStatus: ScheduleStatus.nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type ReportSchedule = z.infer<typeof ReportSchedule>;

export const ReportDelivery = z.strictObject({
  id: Uuid,
  scheduleId: Uuid,
  status: DeliveryStatus,
  recipientCount: z.number().int().min(0),
  pdfBytes: z.number().int().min(0),
  errorCode: z.string().nullable(),
  deliveredAt: z.iso.datetime({ offset: true }),
});
export type ReportDelivery = z.infer<typeof ReportDelivery>;

export const ReportScheduleListResponse = z.strictObject({
  schedules: z.array(ReportSchedule),
  deliveries: z.array(ReportDelivery),
  emailConfigured: z.boolean(),
});
export type ReportScheduleListResponse = z.infer<typeof ReportScheduleListResponse>;

