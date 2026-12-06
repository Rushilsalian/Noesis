import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@noesis/db/service', () => ({ createServiceSupabase: () => null }));

import { DASHBOARD, USER, WS, chartRow, dashboardRow, makeFakeDb, type Call, type Reply } from '../embed/test-fakes';
import { rowToChart } from '../embed/mappers';
import { renderDashboardReportPdf } from './pdf-renderer';
import { getEmailConfig, sendReportEmail } from './mailer';
import { computeNextRunAt, createReportSchedule, runDueReportSchedules } from './service';

const SCHED_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
let fake: ReturnType<typeof makeFakeDb>;
let scheduleRow: Record<string, unknown>;

const spec = {
  id: DASHBOARD,
  workspaceId: WS,
  name: 'Executive Sales',
  slug: 'exec-sales',
  status: 'published' as const,
  version: 2,
  publishedAt: '2026-12-01T00:00:00.000Z',
  filters: [],
  charts: [rowToChart(chartRow())],
};

const replies = (c: Call): Reply => {
  switch (c.table) {
    case 'noesis_workspace_members':
      return { data: { role: 'editor' } };
    case 'noesis_dashboards':
      return { data: { ...dashboardRow(), published_spec: spec } };
    case 'noesis_charts':
      return { data: [chartRow()] };
    case 'noesis_report_schedules':
      if (c.op === 'select' && !c.filters.some(([k]) => k === 'eq:enabled')) {
        return { data: null, count: 0 };
      }
      if (c.op === 'select') return { data: [scheduleRow] };
      return { data: scheduleRow };
    case 'noesis_report_deliveries':
      return {
        data: {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          schedule_id: SCHED_ID,
          status: 'sent',
          recipient_count: 1,
          pdf_bytes: 512,
          error_code: null,
          delivered_at: '2026-12-05T08:00:00.000Z',
        },
      };
    default:
      return { data: null };
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  scheduleRow = {
    id: SCHED_ID,
    workspace_id: WS,
    dashboard_id: DASHBOARD,
    name: 'Morning digest',
    cadence: 'daily',
    hour_utc: 8,
    day_of_week: null,
    day_of_month: null,
    tenant_value: 'acme',
    filter_values: {},
    recipients: ['ops@acme.in'],
    include_pdf: true,
    enabled: true,
    next_run_at: '2026-12-05T08:00:00.000Z',
    last_run_at: null,
    last_status: null,
    created_at: '2026-12-01T00:00:00.000Z',
  };
  fake = makeFakeDb(replies);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('scheduled email & PDF reports', () => {
  it('computes deterministic next UTC run times for daily, weekly, and monthly cadences', () => {
    const from = new Date('2026-12-05T09:00:00.000Z'); // Saturday
    expect(computeNextRunAt({ cadence: 'daily', hourUtc: 8, dayOfWeek: null, dayOfMonth: null, from }).toISOString()).toBe(
      '2026-12-06T08:00:00.000Z',
    );
    expect(computeNextRunAt({ cadence: 'weekly', hourUtc: 8, dayOfWeek: 1, dayOfMonth: null, from }).toISOString()).toBe(
      '2026-12-07T08:00:00.000Z',
    );
    expect(computeNextRunAt({ cadence: 'monthly', hourUtc: 8, dayOfWeek: null, dayOfMonth: 15, from }).toISOString()).toBe(
      '2026-12-15T08:00:00.000Z',
    );
  });

  it('renders a valid PDF 1.4 buffer containing dashboard header and INR/table lines', () => {
    const pdf = renderDashboardReportPdf({
      dashboardName: 'Executive Sales',
      scheduleName: 'Weekly digest',
      tenantValue: 'acme',
      generatedAtIso: '2026-12-05T08:00:00.000Z',
      charts: [
        {
          chart: rowToChart(chartRow())!,
          result: {
            columns: [
              { key: 'region', label: 'Region', role: 'dimension', type: 'string' },
              { key: 'orders', label: 'Orders', role: 'measure', type: 'measure' },
            ],
            rows: [['West', 420]],
            rowCount: 1,
            truncated: false,
            cache: 'hit',
            durationMs: 2,
          },
        },
      ],
    });
    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text).toContain('Executive Sales');
    expect(text).toContain('West | 420');
    expect(text.endsWith('%%EOF\n')).toBe(true);
  });

  it('creates a report schedule cleanly and sends PDF via mocked SMTP transport in cron runner', async () => {
    const created = await createReportSchedule(
      USER,
      DASHBOARD,
      {
        name: 'Morning digest',
        cadence: 'daily',
        hourUtc: 8,
        dayOfWeek: null,
        dayOfMonth: null,
        tenantValue: 'acme',
        filterValues: {},
        recipients: ['ops@acme.in'],
        includePdf: true,
        enabled: true,
      },
      { db: fake.db, now: () => new Date('2026-12-05T06:00:00.000Z') },
    );
    expect(created.ok).toBe(true);

    expect(getEmailConfig({})).toBeNull();
    const smtpCfg = getEmailConfig({
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '465',
      SMTP_USER: 'reports@noesis.test',
      SMTP_PASS: 'app-pass',
    });
    expect(smtpCfg).toEqual({
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      user: 'reports@noesis.test',
      pass: 'app-pass',
      fromEmail: 'Noesis Reports <reports@noesis.test>',
    });

    const mockSendMail = vi.fn().mockResolvedValue(undefined);
    const emailRes = await sendReportEmail(
      smtpCfg!,
      {
        to: ['ops@acme.in'],
        dashboardName: 'Exec',
        scheduleName: 'Daily',
        tenantValue: 'acme',
        chartSummaries: [{ title: 'Orders', lineCount: 1 }],
        pdfBuffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
      },
      mockSendMail,
    );
    expect(emailRes.ok).toBe(true);
    expect(mockSendMail).toHaveBeenCalledTimes(1);

    // Cron returns unconfigured when SMTP_HOST is missing
    const cronUnconf = await runDueReportSchedules({ db: fake.db, emailConfig: null });
    expect(cronUnconf).toEqual({ due: 0, sent: 0, failed: 0, unconfigured: true });

    // Cron runs due schedules when SMTP is configured
    const cronOk = await runDueReportSchedules({
      db: fake.db,
      now: () => new Date('2026-12-05T09:00:00.000Z'),
      emailConfig: smtpCfg,
      runDeps: {
        store: {
          loadDataset: async () => null,
          loadDatasource: async () => null,
          get: async () => null,
          put: async () => undefined,
          purgeExpired: async () => undefined,
        },
        getConnector: () => {
          throw new Error('offline_mock');
        },
      },
      sendMail: mockSendMail,
    });
    expect(cronOk).toEqual({ due: 1, sent: 1, failed: 0, unconfigured: false });
  });
});
