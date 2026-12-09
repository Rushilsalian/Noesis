import nodemailer from 'nodemailer';
import { defaultAtlasRange, type AtlasCity, type AtlasWatchMetric } from '@noesis/shared';
import { rpcShapes, rpcSummary, type AtlasDb, type SummaryRaw } from './atlas-rpc';
import { monthStart } from './mappers';

export interface WatchRow {
  id: string;
  workspace_id: string;
  user_id: string;
  micromarket_id: string;
  city: AtlasCity;
  metric: AtlasWatchMetric;
  min_delta: number;
  email_enabled: boolean;
  last_value: number | null;
}

export interface WatchEvalSummary {
  evaluated: number;
  triggered: number;
  emailed: number;
  skippedEmail: number;
}

export function metricValueForSummary(row: SummaryRaw | undefined, metric: AtlasWatchMetric): number {
  if (!row) return 0;
  if (metric === 'units_launched') return row.units_launched;
  if (metric === 'completions_due') return row.completions_due;
  return row.projects_total;
}

const METRIC_LABELS: Record<AtlasWatchMetric, string> = {
  projects_total: 'Mapped features',
  units_launched: 'Tagged flats',
  completions_due: 'Planned completions',
};

export function computeWatchDelta(
  previousValue: number | null,
  currentValue: number,
  minDelta: number,
): { triggered: boolean; delta: number } {
  if (previousValue === null) {
    return { triggered: false, delta: 0 };
  }
  const delta = currentValue - previousValue;
  return { triggered: Math.abs(delta) >= minDelta, delta };
}

export function formatAlertSummary(args: {
  marketName: string;
  city: AtlasCity;
  metric: AtlasWatchMetric;
  previousValue: number;
  currentValue: number;
  delta: number;
}): string {
  const dir = args.delta >= 0 ? `+${String(args.delta)}` : String(args.delta);
  return `${args.marketName} (${args.city}): ${METRIC_LABELS[args.metric]} changed from ${String(args.previousValue)} to ${String(args.currentValue)} (${dir}).`;
}

export interface AtlasSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  fromEmail: string;
}

export type AtlasSendMailFn = (
  cfg: AtlasSmtpConfig,
  mail: { from: string; to: string; subject: string; text: string },
) => Promise<void>;

export function getAtlasSmtpConfig(env: Record<string, string | undefined> = process.env): AtlasSmtpConfig | null {
  const host = (env.NOESIS_SMTP_HOST ?? env.SMTP_HOST)?.trim() ?? '';
  if (!host) return null;
  const rawPort = Number.parseInt((env.NOESIS_SMTP_PORT ?? env.SMTP_PORT)?.trim() || '587', 10);
  const port = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 587;
  const rawSecure = (env.NOESIS_SMTP_SECURE ?? env.SMTP_SECURE)?.trim().toLowerCase();
  const secure = rawSecure ? rawSecure === 'true' || rawSecure === '1' : port === 465;
  const user = (env.NOESIS_SMTP_USER ?? env.SMTP_USER)?.trim() || undefined;
  const pass = (env.NOESIS_SMTP_PASS ?? env.SMTP_PASS)?.trim() || undefined;
  const fromEmail =
    (env.NOESIS_SMTP_FROM ?? env.SMTP_FROM)?.trim() ||
    env.NOESIS_REPORTS_FROM_EMAIL?.trim() ||
    (user ? `Atlas by Noesis <${user}>` : 'Atlas by Noesis <noreply@localhost>');
  return {
    host,
    port,
    secure,
    ...(user !== undefined ? { user } : {}),
    ...(pass !== undefined ? { pass } : {}),
    fromEmail,
  };
}

async function defaultAtlasSendMail(
  cfg: AtlasSmtpConfig,
  mail: { from: string; to: string; subject: string; text: string },
): Promise<void> {
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    ...(cfg.user && cfg.pass ? { auth: { user: cfg.user, pass: cfg.pass } } : {}),
  });
  await transporter.sendMail(mail);
}

async function sendWatchEmail(args: {
  smtpCfg: AtlasSmtpConfig | null;
  toEmail: string;
  summaryText: string;
  marketName: string;
  sendMail: AtlasSendMailFn;
}): Promise<'sent' | 'skipped' | 'failed'> {
  if (!args.smtpCfg) return 'skipped';
  try {
    await args.sendMail(args.smtpCfg, {
      from: args.smtpCfg.fromEmail,
      to: args.toEmail,
      subject: `[Atlas by Noesis Alert] ${args.marketName}`,
      text: args.summaryText,
    });
    return 'sent';
  } catch {
    return 'failed';
  }
}

/**
 * Evaluates all watched micro-markets against the latest 24-month Atlas summary, records alerts
 * when `abs(current - last_value) >= min_delta`, and sends SMTP emails only when `SMTP_HOST` is configured.
 */
export async function evaluateAtlasWatches(
  db: AtlasDb,
  opts: { sendMail?: AtlasSendMailFn; now?: Date } = {},
): Promise<WatchEvalSummary> {
  const now = opts.now ?? new Date();
  const sendMail = opts.sendMail ?? defaultAtlasSendMail;
  const smtpCfg = getAtlasSmtpConfig();

  const { data: watchesRaw, error: watchesErr } = await db
    .from('noesis_atlas_watches')
    .select('id,workspace_id,user_id,micromarket_id,city,metric,min_delta,email_enabled,last_value');
  if (watchesErr) throw new Error('watches_load_failed');

  const watches = (watchesRaw ?? []) as unknown as WatchRow[];
  if (watches.length === 0) {
    return { evaluated: 0, triggered: 0, emailed: 0, skippedEmail: 0 };
  }

  const cities = [...new Set(watches.map((w) => w.city))];
  const range = defaultAtlasRange(now);
  const summaryByCity = new Map<AtlasCity, Map<string, SummaryRaw>>();
  const namesByCity = new Map<AtlasCity, Map<string, string>>();

  await Promise.all(
    cities.map(async (city) => {
      const [rows, shapes] = await Promise.all([
        rpcSummary(db, {
          city,
          from: monthStart(range.from),
          to: monthStart(range.to),
          statuses: null,
        }),
        rpcShapes(db, city),
      ]);
      const mMap = new Map<string, SummaryRaw>();
      for (const r of rows) {
        if (r.micromarket_id) mMap.set(r.micromarket_id, r);
      }
      summaryByCity.set(city, mMap);
      const nMap = new Map<string, string>();
      for (const f of shapes.features) nMap.set(f.properties.id, f.properties.name);
      namesByCity.set(city, nMap);
    }),
  );

  let evaluated = 0;
  let triggered = 0;
  let emailed = 0;
  let skippedEmail = 0;
  const emailCache = new Map<string, string | null>();
  const nowIso = now.toISOString();

  for (const w of watches) {
    evaluated += 1;
    const row = summaryByCity.get(w.city)?.get(w.micromarket_id);
    const currentValue = metricValueForSummary(row, w.metric);
    const { triggered: didTrigger, delta } = computeWatchDelta(w.last_value, currentValue, w.min_delta);

    if (didTrigger && w.last_value !== null) {
      triggered += 1;
      const marketName = namesByCity.get(w.city)?.get(w.micromarket_id) ?? 'Watched micro-market';
      const summary = formatAlertSummary({
        marketName,
        city: w.city,
        metric: w.metric,
        previousValue: w.last_value,
        currentValue,
        delta,
      });

      let emailStatus: 'sent' | 'skipped' | 'failed' = 'skipped';
      if (w.email_enabled && smtpCfg) {
        let userEmail = emailCache.get(w.user_id);
        if (userEmail === undefined) {
          try {
            const userRes = await db
              .from('noesis_users')
              .select('email')
              .eq('id', w.user_id)
              .maybeSingle();
            userEmail = userRes.data?.email ?? null;
          } catch {
            userEmail = null;
          }
          emailCache.set(w.user_id, userEmail);
        }
        if (userEmail) {
          emailStatus = await sendWatchEmail({
            smtpCfg,
            toEmail: userEmail,
            summaryText: summary,
            marketName,
            sendMail,
          });
        }
      }
      if (emailStatus === 'sent') emailed += 1;
      else skippedEmail += 1;

      await db.from('noesis_atlas_alerts').insert({
        watch_id: w.id,
        workspace_id: w.workspace_id,
        user_id: w.user_id,
        micromarket_id: w.micromarket_id,
        city: w.city,
        metric: w.metric,
        previous_value: w.last_value,
        current_value: currentValue,
        delta,
        summary,
        email_status: emailStatus,
      });
    }

    await db
      .from('noesis_atlas_watches')
      .update({ last_value: currentValue, last_evaluated_at: nowIso })
      .eq('id', w.id);
  }

  return { evaluated, triggered, emailed, skippedEmail };
}

