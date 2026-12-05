'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import Image from 'next/image';
import { NoesisChart } from '@noesis/charts';
import {
  BillingSummaryResponse,
  CheckoutResponse,
  ManualPaymentSubmissionSchema,
  ManualUpiQrResponse,
  PLAN_DEFINITIONS,
  PaidPlanSlug,
  UsageDashboardResponse,
  type BillingSummaryResponse as BillingSummaryData,
  type ChartSpec,
  type ManualUpiQrResponse as ManualUpiQrData,
  type PaidPlanSlug as PaidPlan,
  type QueryResult,
  type UsageDashboardResponse as UsageDashboardData,
} from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { Check, Copy, CreditCard, QrCode, ShieldAlert, Upload } from 'lucide-react';
import { call, describeError } from './api';
import { Badge, PageHeader, dangerButton, useChartTheme } from './console-ui';

const ZERO_UUID = '00000000-0000-4000-8000-000000000000';
const PAID_PLANS: readonly PaidPlan[] = ['starter', 'growth', 'atlas', 'all'];

function inr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function makeKpiSpec(id: string, title: string, key: string, style: 'number' | 'percent', decimals = 0): ChartSpec {
  return {
    id,
    dashboardId: ZERO_UUID,
    datasetId: ZERO_UUID,
    title,
    type: 'kpi',
    query: { datasetId: ZERO_UUID, dimensions: [], measures: [key], filters: [], sort: [], limit: 1 },
    viz: {
      stacked: false,
      horizontal: false,
      showLegend: false,
      valueFormat: { style, notation: 'indian', compact: false, decimals },
    },
    position: { x: 0, y: 0, w: 3, h: 2 },
  };
}

function kpiResult(key: string, label: string, value: number): QueryResult {
  return {
    columns: [{ key, label, role: 'measure', type: 'measure' }],
    rows: [[value]],
    rowCount: 1,
    truncated: false,
    cache: 'bypass',
    durationMs: 1,
  };
}

function makeSeriesSpec(id: string, title: string, type: 'bar' | 'line', measures: string[]): ChartSpec {
  return {
    id,
    dashboardId: ZERO_UUID,
    datasetId: ZERO_UUID,
    title,
    type,
    query: {
      datasetId: ZERO_UUID,
      dimensions: [{ field: 'day', grain: 'day' }],
      measures,
      filters: [],
      sort: [],
      limit: 90,
    },
    viz: {
      stacked: false,
      horizontal: false,
      showLegend: measures.length > 1,
      valueFormat: { style: 'number', notation: 'indian', compact: false, decimals: 0 },
    },
    position: { x: 0, y: 0, w: 6, h: 4 },
  };
}

export function BillingSettings({ workspaceId, role }: { workspaceId: string; role: string }): ReactNode {
  const theme = useChartTheme();
  const canManage = role === 'owner' || role === 'admin';
  const [summary, setSummary] = useState<BillingSummaryData | null>(null);
  const [usage, setUsage] = useState<UsageDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyPlan, setBusyPlan] = useState<PaidPlan | 'cancel' | null>(null);
  const [notice, setNotice] = useState<{ text: string; url?: string | null } | null>(null);
  const [upiQr, setUpiQr] = useState<ManualUpiQrData | null>(null);
  const [loadingQrPlan, setLoadingQrPlan] = useState<PaidPlan | null>(null);
  const [utrReference, setUtrReference] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [refreshNonce, setRefreshNonce] = useState(0);

  const reload = useCallback(async () => {
    setRefreshNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    let active = true;
    void (async () => {
      const [sRes, uRes] = await Promise.all([
        call(`/api/v1/billing?workspaceId=${encodeURIComponent(workspaceId)}`, {
          schema: BillingSummaryResponse,
          signal: ac.signal,
        }),
        call(`/api/v1/billing/usage?workspaceId=${encodeURIComponent(workspaceId)}&days=30`, {
          schema: UsageDashboardResponse,
          signal: ac.signal,
        }),
      ]);
      if (!active || ac.signal.aborted) return;
      if (!sRes.ok) {
        setError(describeError(sRes.error));
        setLoading(false);
        return;
      }
      setSummary(sRes.data);
      if (uRes.ok) setUsage(uRes.data);
      setError(null);
      setLoading(false);
    })();
    return () => {
      active = false;
      ac.abort();
    };
  }, [workspaceId, refreshNonce]);

  const handleCheckout = async (plan: PaidPlan) => {
    setBusyPlan(plan);
    setError(null);
    setNotice(null);
    const res = await call('/api/v1/billing/checkout', {
      method: 'POST',
      body: { workspaceId, plan },
      schema: CheckoutResponse,
    });
    setBusyPlan(null);
    if (!res.ok) {
      setError(describeError(res.error));
      return;
    }
    setNotice({
      text: `Subscription ${res.data.subscriptionId} created (${PLAN_DEFINITIONS[plan].name}). Complete mandate authorisation in Razorpay.`,
      url: res.data.shortUrl,
    });
    if (res.data.shortUrl) {
      window.open(res.data.shortUrl, '_blank', 'noopener,noreferrer');
    }
    await reload();
  };

  const handleOpenUpi = async (plan: PaidPlan) => {
    setLoadingQrPlan(plan);
    setError(null);
    setNotice(null);
    const res = await call(
      `/api/v1/billing/manual/qr?workspaceId=${encodeURIComponent(workspaceId)}&plan=${encodeURIComponent(plan)}`,
      { schema: ManualUpiQrResponse },
    );
    setLoadingQrPlan(null);
    if (!res.ok) {
      setError(describeError(res.error));
      return;
    }
    setUpiQr(res.data);
    setUtrReference('');
    setProofFile(null);
    setCopiedUpi(false);
  };

  const handleCopyUpiId = async () => {
    if (!upiQr) return;
    try {
      await navigator.clipboard.writeText(upiQr.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setError('Could not copy UPI ID to clipboard.');
    }
  };

  const handleSubmitProof = async (e: FormEvent) => {
    e.preventDefault();
    if (!upiQr) return;
    if (!proofFile) {
      setError('Please upload your payment screenshot or receipt PDF.');
      return;
    }
    setUploadingProof(true);
    setError(null);
    setNotice(null);
    const fd = new FormData();
    fd.append('workspaceId', workspaceId);
    fd.append('plan', upiQr.plan);
    fd.append('utrReference', utrReference.trim());
    fd.append('proof', proofFile);

    try {
      const resp = await fetch('/api/v1/billing/manual', {
        method: 'POST',
        body: fd,
        credentials: 'same-origin',
      });
      const json: unknown = await resp.json().catch(() => null);
      setUploadingProof(false);
      if (!resp.ok) {
        const errMsg =
          json &&
          typeof json === 'object' &&
          'error' in json &&
          json.error &&
          typeof json.error === 'object' &&
          'message' in json.error &&
          typeof json.error.message === 'string'
            ? json.error.message
            : 'Could not submit payment proof.';
        setError(errMsg);
        return;
      }
      const parsed = ManualPaymentSubmissionSchema.safeParse(json);
      const targetEmail = upiQr.adminEmail;
      setUpiQr(null);
      setUtrReference('');
      setProofFile(null);
      setNotice({
        text: parsed.success
          ? `Payment proof (${parsed.data.utrReference}) sent to ${targetEmail} for verification. You will receive an email confirmation once approved or rejected.`
          : `Payment proof sent to ${targetEmail} for verification.`,
      });
      await reload();
    } catch {
      setUploadingProof(false);
      setError('Network error while uploading payment proof.');
    }
  };

  const handleCancel = async () => {
    setBusyPlan('cancel');
    setError(null);
    setNotice(null);
    const res = await call('/api/v1/billing/cancel', {
      method: 'POST',
      body: { workspaceId },
      schema: BillingSummaryResponse,
    });
    setBusyPlan(null);
    if (!res.ok) {
      setError(describeError(res.error));
      return;
    }
    setSummary(res.data);
    setNotice({ text: 'Cancellation scheduled at the end of the current billing period.' });
  };

  const specs = useMemo(
    () => ({
      queries: makeKpiSpec('00000000-0000-4000-8000-000000000001', 'Queries (30d)', 'queries_30d', 'number'),
      cache: makeKpiSpec('00000000-0000-4000-8000-000000000002', 'Cache hit rate', 'cache_hit_pct', 'percent', 1),
      p95: makeKpiSpec('00000000-0000-4000-8000-000000000003', 'P95 latency (ms)', 'p95_ms', 'number'),
      mav: makeKpiSpec('00000000-0000-4000-8000-000000000004', 'Monthly active viewers', 'mav_month', 'number'),
      dailyQueries: makeSeriesSpec(
        '00000000-0000-4000-8000-000000000005',
        'Embed queries & cache hits (30d)',
        'bar',
        ['queries', 'cache_hits'],
      ),
      dailyMav: makeSeriesSpec('00000000-0000-4000-8000-000000000006', 'Daily unique viewers (30d)', 'line', ['mav']),
    }),
    [],
  );

  const sub = summary?.subscription ?? null;
  const subActive =
    sub !== null && (sub.status === 'active' || sub.status === 'authenticated' || sub.status === 'pending');

  return (
    <section data-testid="billing-settings-page" className="space-y-6">
      <PageHeader
        title="Billing & usage"
        description="Manage your workspace INR subscription and monitor monthly dashboards, viewers, and cache performance."
      />

      {error ? (
        <div role="alert" className="rounded-lg border border-danger/40 bg-card p-4 text-small text-danger">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="rounded-lg border bg-card p-4 text-small text-foreground">
          <p>{notice.text}</p>
          {notice.url ? (
            <p className="mt-2">
              <a
                href={notice.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline underline-offset-4"
              >
                Open Razorpay checkout link
              </a>
            </p>
          ) : null}
        </div>
      ) : null}

      {!canManage ? (
        <div role="note" className="flex gap-3 rounded-lg border bg-card p-4">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <p className="text-small text-muted-foreground">
            Only workspace owners and admins can upgrade or cancel subscriptions. You can still inspect live quota usage
            below.
          </p>
        </div>
      ) : null}

      <div className="rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <CreditCard aria-hidden="true" className="size-4 text-muted-foreground" />
              <h2 className="text-base font-semibold text-foreground">
                {loading || !summary ? 'Current plan' : `${summary.planName} (${inr(summary.monthlyInr)}/mo)`}
              </h2>
              {sub ? (
                <Badge tone={sub.status === 'active' ? 'ok' : sub.status === 'halted' ? 'bad' : 'neutral'}>
                  {sub.status}
                </Badge>
              ) : null}
            </div>
            {summary ? (
              <p className="mt-1 text-small text-muted-foreground">
                Dashboards: {summary.usage.dashboards} / {summary.limits.maxDashboards} · Monthly Active Viewers:{' '}
                {summary.usage.mav} / {summary.limits.maxMav} · Atlas cities: {summary.limits.atlasCities} · Branding:{' '}
                {summary.limits.hideBranding ? 'White-label' : 'Powered by Noesis'}
              </p>
            ) : null}
            {sub?.cancelledAt ? (
              <p className="mt-1 text-small text-muted-foreground">
                Scheduled to cancel
                {sub.currentEnd ? ` after ${new Date(sub.currentEnd).toLocaleDateString('en-IN')}` : ''}.
              </p>
            ) : null}
          </div>
          {canManage && subActive && !sub?.cancelledAt ? (
            <button
              type="button"
              className={dangerButton}
              disabled={busyPlan !== null}
              onClick={() => void handleCancel()}
            >
              {busyPlan === 'cancel' ? 'Cancelling…' : 'Cancel at period end'}
            </button>
          ) : null}
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-base font-semibold text-foreground">Available plans (INR / month)</h2>
        {summary && !summary.billingConfigured && !summary.manualUpi.enabled ? (
          <p className="mb-3 text-small text-muted-foreground">
            Payment checkout is not configured in this environment yet. Set <code className="mx-1 font-mono">MANUAL_UPI_ID</code>{' '}
            and <code className="mx-1 font-mono">SMTP_HOST</code> for manual UPI verification (or{' '}
            <code className="mx-1 font-mono">RAZORPAY_*</code> keys for automated billing).
          </p>
        ) : null}
        {summary && summary.manualUpi.enabled && !summary.manualUpi.emailConfigured ? (
          <p className="mb-3 text-small text-muted-foreground">
            Manual UPI QR is active, but <code className="mx-1 font-mono">SMTP_HOST</code> is unset — proof uploads return
            503 until SMTP email delivery is configured.
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PAID_PLANS.map((slug) => {
            const p = PLAN_DEFINITIONS[slug];
            const isCurrent = summary?.plan === slug;
            return (
              <div key={slug} className="flex flex-col justify-between rounded-lg border bg-card p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-medium text-foreground">{p.name}</h3>
                    {isCurrent ? <Badge tone="ok">Current</Badge> : null}
                  </div>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {inr(p.monthlyInr)}
                    <span className="text-small font-normal text-muted-foreground">/mo</span>
                  </p>
                  <p className="mt-2 text-small text-muted-foreground">{p.tagline}</p>
                  <ul className="mt-3 space-y-1 text-small text-muted-foreground">
                    <li>{p.maxDashboards} published dashboards</li>
                    <li>{p.maxMav.toLocaleString('en-IN')} monthly active viewers</li>
                    <li>{p.atlasCities > 0 ? `${p.atlasCities} Atlas region (MMR)` : 'No Atlas city license'}</li>
                    <li>{p.hideBranding ? 'Remove Powered by Noesis badge' : 'Includes Powered by Noesis badge'}</li>
                  </ul>
                </div>
                {canManage ? (
                  <div className="mt-4 space-y-2">
                    <Button
                      type="button"
                      variant={isCurrent ? 'outline' : 'default'}
                      size="sm"
                      className="w-full"
                      disabled={isCurrent || loadingQrPlan !== null || busyPlan !== null}
                      onClick={() => void handleOpenUpi(PaidPlanSlug.parse(slug))}
                    >
                      <QrCode aria-hidden="true" className="mr-1.5 size-4" />
                      {isCurrent
                        ? 'Active plan'
                        : loadingQrPlan === slug
                          ? 'Generating QR…'
                          : 'Pay via UPI'}
                    </Button>
                    {summary?.billingConfigured ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full"
                        disabled={isCurrent || busyPlan !== null}
                        onClick={() => void handleCheckout(PaidPlanSlug.parse(slug))}
                      >
                        {busyPlan === slug ? 'Starting checkout…' : 'Upgrade with Razorpay'}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {upiQr ? (
        <div data-testid="manual-upi-panel" className="rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Pay via UPI — {upiQr.planName} ({inr(upiQr.amountInr)}/mo)
              </h3>
              <p className="mt-1 text-small text-muted-foreground">
                Scan the QR code or transfer {inr(upiQr.amountInr)} to the UPI ID below, then upload your payment screenshot
                or PDF receipt for verification.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setUpiQr(null)}>
              Close
            </Button>
          </div>

          <div className="mt-4 grid gap-6 md:grid-cols-[220px_1fr]">
            <div className="flex flex-col items-center gap-3">
              <Image
                unoptimized
                src={`data:image/svg+xml;utf8,${encodeURIComponent(upiQr.qrSvg)}`}
                alt={`UPI QR code for ${upiQr.planName}`}
                width={192}
                height={192}
                className="size-48 rounded-lg border bg-background p-2"
              />
              <div className="flex w-full items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5">
                <code className="truncate font-mono text-xs text-foreground">{upiQr.upiId}</code>
                <button
                  type="button"
                  onClick={() => void handleCopyUpiId()}
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-foreground hover:underline"
                >
                  {copiedUpi ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copiedUpi ? 'Copied' : 'Copy'}
                </button>
              </div>
              <a
                href={upiQr.upiUri}
                className="text-xs font-medium text-foreground underline underline-offset-4"
              >
                Open in UPI app
              </a>
            </div>

            <form onSubmit={(e) => void handleSubmitProof(e)} className="space-y-4">
              <div>
                <label htmlFor="upi-utr" className="block text-small font-medium text-foreground">
                  UTR / UPI Transaction ID
                </label>
                <input
                  id="upi-utr"
                  type="text"
                  required
                  minLength={6}
                  maxLength={64}
                  value={utrReference}
                  onChange={(e) => setUtrReference(e.target.value)}
                  placeholder="e.g. 429001122334"
                  className="mt-1.5 w-full rounded-md border bg-background px-3 py-2 font-mono text-small text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="upi-proof" className="block text-small font-medium text-foreground">
                  Payment screenshot or receipt (PNG, JPEG, WEBP, or PDF — max 5 MB)
                </label>
                <input
                  id="upi-proof"
                  type="file"
                  required
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                  className="mt-1.5 block w-full text-small text-muted-foreground file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-1.5 file:text-small file:font-medium file:text-foreground"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={uploadingProof}>
                  <Upload aria-hidden="true" className="mr-1.5 size-4" />
                  {uploadingProof ? 'Submitting proof…' : 'Submit proof for verification'}
                </Button>
                <span className="text-xs text-muted-foreground">
                  Sent to {upiQr.adminEmail} with one-click Approve/Reject verification.
                </span>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {summary && summary.manualPayments.length > 0 ? (
        <div className="rounded-lg border bg-card p-5">
          <h3 className="text-base font-semibold text-foreground">Manual UPI payment submissions</h3>
          <div className="mt-3 divide-y">
            {summary.manualPayments.map((mp) => (
              <div key={mp.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-small">
                <div>
                  <span className="font-medium text-foreground">{PLAN_DEFINITIONS[mp.targetPlan].name}</span>{' '}
                  <span className="text-muted-foreground">
                    · {inr(mp.amountInr)} · UTR <code className="font-mono">{mp.utrReference}</code> ·{' '}
                    {mp.proofFilename}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={mp.status === 'approved' ? 'ok' : mp.status === 'rejected' ? 'bad' : 'neutral'}>
                    {mp.status}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(mp.createdAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">Embed usage &amp; performance (last 30 days)</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border bg-card p-4">
            <p className="mb-2 text-small font-medium text-muted-foreground">Embed queries (30d)</p>
            <NoesisChart
              spec={specs.queries}
              result={usage ? kpiResult('queries_30d', 'Queries', usage.kpis.queries30d) : null}
              theme={theme}
              locale="en-IN"
              loading={loading}
              height={110}
            />
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="mb-2 text-small font-medium text-muted-foreground">Cache hit rate</p>
            <NoesisChart
              spec={specs.cache}
              result={usage ? kpiResult('cache_hit_pct', 'Cache hit rate', usage.kpis.cacheHitPct / 100) : null}
              theme={theme}
              locale="en-IN"
              loading={loading}
              height={110}
            />
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="mb-2 text-small font-medium text-muted-foreground">Max P95 query latency (ms)</p>
            <NoesisChart
              spec={specs.p95}
              result={usage ? kpiResult('p95_ms', 'P95 (ms)', usage.kpis.p95LatencyMs) : null}
              theme={theme}
              locale="en-IN"
              loading={loading}
              height={110}
            />
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="mb-2 text-small font-medium text-muted-foreground">Monthly active viewers</p>
            <NoesisChart
              spec={specs.mav}
              result={usage ? kpiResult('mav_month', 'MAV (month)', usage.kpis.mavMonth) : null}
              theme={theme}
              locale="en-IN"
              loading={loading}
              height={110}
            />
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border bg-card p-4">
            <h3 className="mb-3 text-sm font-medium text-foreground">Daily embed queries vs cache hits</h3>
            <NoesisChart
              spec={specs.dailyQueries}
              result={usage?.dailyQueries ?? null}
              theme={theme}
              locale="en-IN"
              loading={loading}
              height={260}
            />
          </div>
          <div className="rounded-lg border bg-card p-4">
            <h3 className="mb-3 text-sm font-medium text-foreground">Daily unique embed viewers</h3>
            <NoesisChart
              spec={specs.dailyMav}
              result={usage?.dailyMav ?? null}
              theme={theme}
              locale="en-IN"
              loading={loading}
              height={260}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

