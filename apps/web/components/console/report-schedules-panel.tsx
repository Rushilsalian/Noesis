'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarClock, Send, Trash2 } from 'lucide-react';
import type { ReportDelivery, ReportSchedule, ScheduleCadence } from '@noesis/shared';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';
import { inputClass } from '../ui';
import { describeError } from './api';
import { Badge, checkClass, dangerButton, selectClass } from './console-ui';
import { schedulesApi } from './resources';

export function ReportSchedulesPanel({
  dashboardId,
  defaultTenantValue,
  onClose,
}: {
  dashboardId: string;
  defaultTenantValue: string;
  onClose: () => void;
}): ReactNode {
  const [schedules, setSchedules] = useState<ReportSchedule[]>([]);
  const [deliveries, setDeliveries] = useState<ReportDelivery[]>([]);
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState('Weekly executive digest');
  const [cadence, setCadence] = useState<ScheduleCadence>('weekly');
  const [hourUtc, setHourUtc] = useState(8);
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [tenantValue, setTenantValue] = useState(defaultTenantValue || 'default');
  const [recipientsRaw, setRecipientsRaw] = useState('');
  const [includePdf, setIncludePdf] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await schedulesApi.list(dashboardId);
      if (!active) return;
      if (!res.ok) {
        setError(describeError(res.error));
        setLoading(false);
        return;
      }
      setSchedules(res.data.schedules);
      setDeliveries(res.data.deliveries);
      setEmailConfigured(res.data.emailConfigured);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [dashboardId, reloadNonce]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const recipients = recipientsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (recipients.length === 0) {
      setError('Enter at least one recipient email.');
      return;
    }
    setBusy(true);
    const res = await schedulesApi.create(dashboardId, {
      name,
      cadence,
      hourUtc,
      dayOfWeek: cadence === 'weekly' ? dayOfWeek : null,
      dayOfMonth: cadence === 'monthly' ? dayOfMonth : null,
      tenantValue,
      filterValues: {},
      recipients,
      includePdf,
      enabled: true,
    });
    setBusy(false);
    if (!res.ok) {
      setError(describeError(res.error));
      return;
    }
    setRecipientsRaw('');
    setNotice(`Schedule "${res.data.name}" saved.`);
    setReloadNonce((n) => n + 1);
  }

  async function handleToggle(s: ReportSchedule) {
    setError(null);
    const res = await schedulesApi.update(dashboardId, s.id, { enabled: !s.enabled });
    if (!res.ok) setError(describeError(res.error));
    else setReloadNonce((n) => n + 1);
  }

  async function handleRunNow(s: ReportSchedule) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await schedulesApi.runNow(dashboardId, s.id);
    setBusy(false);
    if (!res.ok) {
      setError(describeError(res.error));
      return;
    }
    setNotice(`Report delivery ${res.data.status} (${res.data.recipientCount} recipients, ${res.data.pdfBytes} bytes PDF).`);
    setReloadNonce((n) => n + 1);
  }

  async function handleDelete(s: ReportSchedule) {
    setError(null);
    const res = await schedulesApi.remove(dashboardId, s.id);
    if (!res.ok) setError(describeError(res.error));
    else setReloadNonce((n) => n + 1);
  }

  return (
    <div data-testid="report-schedules-panel" className="mb-4 space-y-4 rounded-lg border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <CalendarClock aria-hidden="true" className="size-4 text-muted-foreground" />
            Scheduled email &amp; PDF reports
          </h2>
          <p className="mt-1 text-small text-muted-foreground">
            Deliver tenant-scoped dashboard snapshots and PDF summaries automatically via Vercel Cron.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      {!emailConfigured ? (
        <div role="note" className="rounded-md border bg-muted/40 p-3 text-small text-muted-foreground">
          Email delivery is paused until <code className="font-mono">SMTP_HOST</code> is configured. You can still
          configure schedules now; manual sends return 503 until configured.
        </div>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <div role="status" className="rounded-md border bg-background p-3 text-small text-foreground">
          {notice}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleCreate(e)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="sched-name" className="text-caption font-medium text-foreground">
            Schedule name
          </label>
          <input id="sched-name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="sched-tenant" className="text-caption font-medium text-foreground">
            Tenant value
          </label>
          <input
            id="sched-tenant"
            value={tenantValue}
            onChange={(e) => setTenantValue(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="sched-cadence" className="text-caption font-medium text-foreground">
            Cadence (UTC {String(hourUtc).padStart(2, '0')}:00)
          </label>
          <div className="flex gap-2">
            <select
              id="sched-cadence"
              value={cadence}
              onChange={(e) => setCadence(e.target.value as ScheduleCadence)}
              className={selectClass}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <input
              type="number"
              aria-label="Hour UTC"
              min={0}
              max={23}
              value={hourUtc}
              onChange={(e) => setHourUtc(Number(e.target.value))}
              className={`${inputClass} !w-20`}
            />
          </div>
        </div>

        {cadence === 'weekly' ? (
          <div className="flex flex-col gap-1">
            <label htmlFor="sched-dow" className="text-caption font-medium text-foreground">
              Day of week
            </label>
            <select
              id="sched-dow"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(Number(e.target.value))}
              className={selectClass}
            >
              <option value={1}>Monday</option>
              <option value={2}>Tuesday</option>
              <option value={3}>Wednesday</option>
              <option value={4}>Thursday</option>
              <option value={5}>Friday</option>
              <option value={6}>Saturday</option>
              <option value={0}>Sunday</option>
            </select>
          </div>
        ) : null}

        {cadence === 'monthly' ? (
          <div className="flex flex-col gap-1">
            <label htmlFor="sched-dom" className="text-caption font-medium text-foreground">
              Day of month (1-28)
            </label>
            <input
              id="sched-dom"
              type="number"
              min={1}
              max={28}
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(Number(e.target.value))}
              className={inputClass}
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-1 sm:col-span-2">
          <label htmlFor="sched-recipients" className="text-caption font-medium text-foreground">
            Recipients (comma-separated emails)
          </label>
          <input
            id="sched-recipients"
            value={recipientsRaw}
            onChange={(e) => setRecipientsRaw(e.target.value)}
            placeholder="finance@acme.in, ops@acme.in"
            className={inputClass}
          />
        </div>

        <div className="flex items-end justify-between gap-3 sm:col-span-2 lg:col-span-3">
          <label className="flex items-center gap-2 text-small text-foreground">
            <input
              type="checkbox"
              checked={includePdf}
              onChange={(e) => setIncludePdf(e.target.checked)}
              className={checkClass}
            />
            Attach PDF dashboard summary
          </label>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? 'Saving…' : 'Add schedule'}
          </Button>
        </div>
      </form>

      {loading ? (
        <p className="text-small text-muted-foreground">Loading schedules…</p>
      ) : schedules.length === 0 ? (
        <p className="text-small text-muted-foreground">No schedules configured for this dashboard yet.</p>
      ) : (
        <div className="space-y-2 border-t pt-3">
          {schedules.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-background p-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-foreground">{s.name}</span>
                  <Badge tone={s.enabled ? 'ok' : 'neutral'}>{s.cadence}</Badge>
                  {s.lastStatus ? (
                    <Badge tone={s.lastStatus === 'sent' ? 'ok' : 'bad'}>{s.lastStatus}</Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-caption text-muted-foreground">
                  Tenant: {s.tenantValue} · {s.recipients.length} recipient(s) · Next:{' '}
                  {new Date(s.nextRunAt).toUTCString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => void handleToggle(s)}>
                  {s.enabled ? 'Pause' : 'Resume'}
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void handleRunNow(s)}>
                  <Send aria-hidden="true" className="size-3.5" />
                  Send now
                </Button>
                <button type="button" className={dangerButton} onClick={() => void handleDelete(s)}>
                  <Trash2 aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {deliveries.length > 0 ? (
        <p className="text-caption text-muted-foreground">
          Latest delivery: {deliveries[0]!.status} ({deliveries[0]!.recipientCount} recipients,{' '}
          {deliveries[0]!.pdfBytes} bytes) at {new Date(deliveries[0]!.deliveredAt).toLocaleString('en-IN')}.
        </p>
      ) : null}
    </div>
  );
}

