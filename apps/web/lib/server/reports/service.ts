import { createEmbedScope, runQuery, type RunDeps } from '@noesis/query-engine';
import {
  ScheduleCadence,
  ScheduleStatus,
  type CreateReportScheduleRequest,
  type Dashboard,
  type DashboardFilterValues,
  type DeliveryStatus,
  type ReportDelivery,
  type ReportSchedule,
  type ReportScheduleListResponse,
  type UpdateReportScheduleRequest,
} from '@noesis/shared';
import type { Db } from '../db';
import { getDb } from '../db';
import { createRunDeps } from '../embed/engine';
import { loadDashboard } from '../embed/dashboards';
import { fail, ok, type EResult } from '../embed/result';
import { getEmailConfig, isEmailConfigured, sendReportEmail, type EmailDeliveryConfig, type SendMailFn } from './mailer';
import { renderDashboardReportPdf, type PdfChartSection } from './pdf-renderer';

export const MAX_SCHEDULES_PER_DASHBOARD = 10;

const SCHEDULE_COLS =
  'id, workspace_id, dashboard_id, name, cadence, hour_utc, day_of_week, day_of_month, tenant_value, filter_values, recipients, include_pdf, enabled, next_run_at, last_run_at, last_status, created_at';

export interface ReportsDeps {
  db?: Db;
  now?: () => Date;
  runDeps?: RunDeps;
  emailConfig?: EmailDeliveryConfig | null;
  sendMail?: SendMailFn;
}

interface RawScheduleRow {
  id: string;
  workspace_id: string;
  dashboard_id: string;
  name: string;
  cadence: string;
  hour_utc: number;
  day_of_week: number | null;
  day_of_month: number | null;
  tenant_value: string;
  filter_values: unknown;
  recipients: string[];
  include_pdf: boolean;
  enabled: boolean;
  next_run_at: string;
  last_run_at: string | null;
  last_status: string | null;
  created_at: string;
}

/** Computes next scheduled UTC timestamp strictly after `from`. */
export function computeNextRunAt(opts: {
  cadence: ScheduleCadence;
  hourUtc: number;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  from?: Date;
}): Date {
  const from = opts.from ?? new Date();
  const base = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), opts.hourUtc, 0, 0, 0),
  );

  if (opts.cadence === 'daily') {
    if (base.getTime() <= from.getTime()) base.setUTCDate(base.getUTCDate() + 1);
    return base;
  }

  if (opts.cadence === 'weekly') {
    const targetDow = opts.dayOfWeek ?? 1;
    const diff = (targetDow - base.getUTCDay() + 7) % 7;
    base.setUTCDate(base.getUTCDate() + diff);
    if (base.getTime() <= from.getTime()) base.setUTCDate(base.getUTCDate() + 7);
    return base;
  }

  const dom = Math.max(1, Math.min(28, opts.dayOfMonth ?? 1));
  base.setUTCDate(dom);
  if (base.getTime() <= from.getTime()) {
    base.setUTCMonth(base.getUTCMonth() + 1, dom);
  }
  return base;
}

function rowToSchedule(row: RawScheduleRow): ReportSchedule {
  const cad = ScheduleCadence.safeParse(row.cadence);
  const st = row.last_status ? ScheduleStatus.safeParse(row.last_status) : null;
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    dashboardId: row.dashboard_id,
    name: row.name,
    cadence: cad.success ? cad.data : 'daily',
    hourUtc: row.hour_utc,
    dayOfWeek: row.day_of_week,
    dayOfMonth: row.day_of_month,
    tenantValue: row.tenant_value,
    filterValues:
      row.filter_values && typeof row.filter_values === 'object' && !Array.isArray(row.filter_values)
        ? (row.filter_values as DashboardFilterValues)
        : {},
    recipients: row.recipients,
    includePdf: row.include_pdf,
    enabled: row.enabled,
    nextRunAt: row.next_run_at,
    lastRunAt: row.last_run_at,
    lastStatus: st?.success ? st.data : null,
    createdAt: row.created_at,
  };
}

function rowToDelivery(row: {
  id: string;
  schedule_id: string;
  status: string;
  recipient_count: number;
  pdf_bytes: number;
  error_code: string | null;
  delivered_at: string;
}): ReportDelivery {
  const status: DeliveryStatus =
    row.status === 'sent' || row.status === 'failed' || row.status === 'unconfigured' ? row.status : 'failed';
  return {
    id: row.id,
    scheduleId: row.schedule_id,
    status,
    recipientCount: row.recipient_count,
    pdfBytes: row.pdf_bytes,
    errorCode: row.error_code,
    deliveredAt: row.delivered_at,
  };
}

export async function listReportSchedules(
  userId: string,
  dashboardId: string,
  deps?: ReportsDeps,
): Promise<EResult<ReportScheduleListResponse>> {
  const db = deps?.db ?? getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'viewer');
  if (!loaded.ok) return loaded.result;

  const [schedRes, delivRes] = await Promise.all([
    db
      .from('noesis_report_schedules')
      .select(SCHEDULE_COLS)
      .eq('dashboard_id', dashboardId)
      .eq('workspace_id', loaded.d.workspaceId)
      .order('created_at', { ascending: false }),
    db
      .from('noesis_report_deliveries')
      .select('id, schedule_id, status, recipient_count, pdf_bytes, error_code, delivered_at')
      .eq('workspace_id', loaded.d.workspaceId)
      .order('delivered_at', { ascending: false })
      .limit(20),
  ]);

  if (schedRes.error) return fail('internal');
  const schedules = ((schedRes.data ?? []) as RawScheduleRow[]).map(rowToSchedule);
  const scheduleIds = new Set(schedules.map((s) => s.id));
  const deliveries = (delivRes.data ?? [])
    .filter((d) => scheduleIds.has(d.schedule_id))
    .map(rowToDelivery);

  return ok({
    schedules,
    deliveries,
    emailConfigured: deps?.emailConfig !== undefined ? deps.emailConfig !== null : isEmailConfigured(),
  });
}

export async function createReportSchedule(
  userId: string,
  dashboardId: string,
  req: CreateReportScheduleRequest,
  deps?: ReportsDeps,
): Promise<EResult<ReportSchedule>> {
  const db = deps?.db ?? getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'editor');
  if (!loaded.ok) return loaded.result;

  const { count } = await db
    .from('noesis_report_schedules')
    .select('id', { count: 'exact', head: true })
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', loaded.d.workspaceId);
  if ((count ?? 0) >= MAX_SCHEDULES_PER_DASHBOARD) {
    return fail('validation_failed', [
      { path: 'schedules', message: `At most ${MAX_SCHEDULES_PER_DASHBOARD} schedules per dashboard.` },
    ]);
  }

  const now = deps?.now ? deps.now() : new Date();
  const nextRunAt = computeNextRunAt({
    cadence: req.cadence,
    hourUtc: req.hourUtc,
    dayOfWeek: req.dayOfWeek,
    dayOfMonth: req.dayOfMonth,
    from: now,
  });

  const { data, error } = await db
    .from('noesis_report_schedules')
    .insert({
      workspace_id: loaded.d.workspaceId,
      dashboard_id: dashboardId,
      name: req.name,
      cadence: req.cadence,
      hour_utc: req.hourUtc,
      day_of_week: req.dayOfWeek,
      day_of_month: req.dayOfMonth,
      tenant_value: req.tenantValue,
      filter_values: req.filterValues as unknown as Record<string, never>,
      recipients: req.recipients,
      include_pdf: req.includePdf,
      enabled: req.enabled,
      next_run_at: nextRunAt.toISOString(),
      created_by: userId,
    })
    .select(SCHEDULE_COLS)
    .single();

  if (error || !data) return fail('internal');
  return ok(rowToSchedule(data as RawScheduleRow), 201);
}

export async function updateReportSchedule(
  userId: string,
  dashboardId: string,
  scheduleId: string,
  req: UpdateReportScheduleRequest,
  deps?: ReportsDeps,
): Promise<EResult<ReportSchedule>> {
  const db = deps?.db ?? getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'editor');
  if (!loaded.ok) return loaded.result;

  const { data: existing, error: exErr } = await db
    .from('noesis_report_schedules')
    .select(SCHEDULE_COLS)
    .eq('id', scheduleId)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', loaded.d.workspaceId)
    .maybeSingle();
  if (exErr) return fail('internal');
  if (!existing) return fail('not_found');

  const cur = existing as RawScheduleRow;
  const cadence = req.cadence ?? (ScheduleCadence.safeParse(cur.cadence).data ?? 'daily');
  const hourUtc = req.hourUtc ?? cur.hour_utc;
  const dayOfWeek = req.dayOfWeek !== undefined ? req.dayOfWeek : cur.day_of_week;
  const dayOfMonth = req.dayOfMonth !== undefined ? req.dayOfMonth : cur.day_of_month;

  if (cadence === 'weekly' && dayOfWeek === null) {
    return fail('validation_failed', [{ path: 'dayOfWeek', message: 'Select a day of week.' }]);
  }
  if (cadence === 'monthly' && dayOfMonth === null) {
    return fail('validation_failed', [{ path: 'dayOfMonth', message: 'Select a day of month (1-28).' }]);
  }

  const nextRunAt = computeNextRunAt({
    cadence,
    hourUtc,
    dayOfWeek,
    dayOfMonth,
    from: deps?.now ? deps.now() : new Date(),
  });

  const { data, error } = await db
    .from('noesis_report_schedules')
    .update({
      ...(req.name !== undefined ? { name: req.name } : {}),
      ...(req.cadence !== undefined ? { cadence: req.cadence } : {}),
      ...(req.hourUtc !== undefined ? { hour_utc: req.hourUtc } : {}),
      ...(req.dayOfWeek !== undefined ? { day_of_week: req.dayOfWeek } : {}),
      ...(req.dayOfMonth !== undefined ? { day_of_month: req.dayOfMonth } : {}),
      ...(req.tenantValue !== undefined ? { tenant_value: req.tenantValue } : {}),
      ...(req.filterValues !== undefined
        ? { filter_values: req.filterValues as unknown as Record<string, never> }
        : {}),
      ...(req.recipients !== undefined ? { recipients: req.recipients } : {}),
      ...(req.includePdf !== undefined ? { include_pdf: req.includePdf } : {}),
      ...(req.enabled !== undefined ? { enabled: req.enabled } : {}),
      next_run_at: nextRunAt.toISOString(),
    })
    .eq('id', scheduleId)
    .eq('workspace_id', loaded.d.workspaceId)
    .select(SCHEDULE_COLS)
    .single();

  if (error || !data) return fail('internal');
  return ok(rowToSchedule(data as RawScheduleRow));
}

export async function deleteReportSchedule(
  userId: string,
  dashboardId: string,
  scheduleId: string,
  deps?: ReportsDeps,
): Promise<EResult<null>> {
  const db = deps?.db ?? getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'editor');
  if (!loaded.ok) return loaded.result;

  const { data, error } = await db
    .from('noesis_report_schedules')
    .delete()
    .eq('id', scheduleId)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', loaded.d.workspaceId)
    .select('id')
    .maybeSingle();

  if (error) return fail('internal');
  if (!data) return fail('not_found');
  return ok(null, 204);
}

async function executeScheduleDelivery(
  db: Db,
  schedule: ReportSchedule,
  dashboard: Dashboard,
  emailCfg: EmailDeliveryConfig,
  deps?: ReportsDeps,
): Promise<ReportDelivery> {
  const now = deps?.now ? deps.now() : new Date();
  const runDeps = deps?.runDeps ?? createRunDeps(db);
  const scope = createEmbedScope(schedule.tenantValue);

  const sections: PdfChartSection[] = await Promise.all(
    dashboard.charts.map(async (chart): Promise<PdfChartSection> => {
      try {
        const result = await runQuery(runDeps, {
          source: 'embed',
          scope,
          spec: chart.query,
          filterValues: schedule.filterValues,
          dashboardFilters: dashboard.filters,
          cache: 'default',
          workspaceId: dashboard.workspaceId,
          requestId: `sched-${schedule.id}`,
          dashboardId: dashboard.id,
          chartId: chart.id,
        });
        return { chart, result };
      } catch (err) {
        return { chart, result: null, error: err instanceof Error ? err.message : 'query_failed' };
      }
    }),
  );

  const pdfBuffer = schedule.includePdf
    ? renderDashboardReportPdf({
        dashboardName: dashboard.name,
        scheduleName: schedule.name,
        tenantValue: schedule.tenantValue,
        generatedAtIso: now.toISOString(),
        charts: sections,
      })
    : null;

  const sent = await sendReportEmail(
    emailCfg,
    {
      to: schedule.recipients,
      dashboardName: dashboard.name,
      scheduleName: schedule.name,
      tenantValue: schedule.tenantValue,
      chartSummaries: sections.map((s) => ({
        title: s.chart.title,
        lineCount: s.result?.rowCount ?? 0,
      })),
      pdfBuffer,
      pdfFilename: `${dashboard.slug}-${now.toISOString().slice(0, 10)}.pdf`,
    },
    deps?.sendMail,
  );

  const deliveryStatus: DeliveryStatus = sent.ok ? 'sent' : 'failed';
  const nextRun = computeNextRunAt({
    cadence: schedule.cadence,
    hourUtc: schedule.hourUtc,
    dayOfWeek: schedule.dayOfWeek,
    dayOfMonth: schedule.dayOfMonth,
    from: now,
  });

  await db
    .from('noesis_report_schedules')
    .update({
      last_run_at: now.toISOString(),
      last_status: sent.ok ? 'sent' : 'failed',
      next_run_at: nextRun.toISOString(),
    })
    .eq('id', schedule.id);

  const { data: deliveryRow } = await db
    .from('noesis_report_deliveries')
    .insert({
      schedule_id: schedule.id,
      workspace_id: schedule.workspaceId,
      status: deliveryStatus,
      recipient_count: schedule.recipients.length,
      pdf_bytes: pdfBuffer?.length ?? 0,
      error_code: sent.ok ? null : sent.errorCode,
      delivered_at: now.toISOString(),
    })
    .select('id, schedule_id, status, recipient_count, pdf_bytes, error_code, delivered_at')
    .single();

  if (deliveryRow) return rowToDelivery(deliveryRow);
  return {
    id: schedule.id,
    scheduleId: schedule.id,
    status: deliveryStatus,
    recipientCount: schedule.recipients.length,
    pdfBytes: pdfBuffer?.length ?? 0,
    errorCode: sent.ok ? null : sent.errorCode,
    deliveredAt: now.toISOString(),
  };
}

/** Runs one schedule manually ("Send test / Run now"); fails closed if email is unconfigured. */
export async function runSingleReportSchedule(
  userId: string,
  dashboardId: string,
  scheduleId: string,
  deps?: ReportsDeps,
): Promise<EResult<ReportDelivery>> {
  const db = deps?.db ?? getDb();
  const loaded = await loadDashboard(db, dashboardId, userId, 'editor');
  if (!loaded.ok) return loaded.result;

  const emailCfg = deps?.emailConfig !== undefined ? deps.emailConfig : getEmailConfig();
  if (!emailCfg) return fail('email_unconfigured');

  const { data, error } = await db
    .from('noesis_report_schedules')
    .select(SCHEDULE_COLS)
    .eq('id', scheduleId)
    .eq('dashboard_id', dashboardId)
    .eq('workspace_id', loaded.d.workspaceId)
    .maybeSingle();
  if (error) return fail('internal');
  if (!data) return fail('not_found');

  const delivery = await executeScheduleDelivery(db, rowToSchedule(data as RawScheduleRow), loaded.d, emailCfg, deps);
  return ok(delivery);
}

/** Cron batch runner: processes up to 25 due schedules per invocation. */
export async function runDueReportSchedules(
  deps?: ReportsDeps,
): Promise<{ due: number; sent: number; failed: number; unconfigured: boolean }> {
  const emailCfg = deps?.emailConfig !== undefined ? deps.emailConfig : getEmailConfig();
  if (!emailCfg) {
    return { due: 0, sent: 0, failed: 0, unconfigured: true };
  }

  const db = deps?.db ?? getDb();
  const now = deps?.now ? deps.now() : new Date();
  const { data: dueRows, error } = await db
    .from('noesis_report_schedules')
    .select(SCHEDULE_COLS)
    .eq('enabled', true)
    .lte('next_run_at', now.toISOString())
    .order('next_run_at', { ascending: true })
    .limit(25);

  if (error || !dueRows || dueRows.length === 0) {
    return { due: 0, sent: 0, failed: 0, unconfigured: false };
  }

  let sent = 0;
  let failed = 0;

  for (const raw of dueRows as RawScheduleRow[]) {
    const sched = rowToSchedule(raw);
    const { data: dashRow } = await db
      .from('noesis_dashboards')
      .select('id, workspace_id, name, slug, status, version, published_at, published_spec')
      .eq('id', sched.dashboardId)
      .eq('workspace_id', sched.workspaceId)
      .maybeSingle();

    const spec = dashRow?.published_spec as Dashboard | null | undefined;
    if (!dashRow || !spec || typeof spec !== 'object') {
      await db
        .from('noesis_report_schedules')
        .update({
          last_status: 'skipped',
          last_run_at: now.toISOString(),
          next_run_at: computeNextRunAt({
            cadence: sched.cadence,
            hourUtc: sched.hourUtc,
            dayOfWeek: sched.dayOfWeek,
            dayOfMonth: sched.dayOfMonth,
            from: now,
          }).toISOString(),
        })
        .eq('id', sched.id);
      continue;
    }

    const delivery = await executeScheduleDelivery(db, sched, spec, emailCfg, deps);
    if (delivery.status === 'sent') sent += 1;
    else failed += 1;
  }

  return { due: dueRows.length, sent, failed, unconfigured: false };
}

