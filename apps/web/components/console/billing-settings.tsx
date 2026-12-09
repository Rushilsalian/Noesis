'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { NoesisChart } from '@noesis/charts';
import {
  BillingSummaryResponse,
  CreatePaymentRequestResponseSchema,
  PLAN_DEFINITIONS,
  PaymentRequestDtoSchema,
  UsageDashboardResponse,
  UtrSchema,
  type BillingSummaryResponse as BillingSummaryData,
  type ChartSpec,
  type CreatePaymentRequestResponse,
  type PaidPlanSlug as PaidPlan,
  type QueryResult,
  type UsageDashboardResponse as UsageDashboardData,
} from '@noesis/shared';
import { Button } from '@noesis/ui/components/button';
import { Check, Copy, CreditCard, ExternalLink, QrCode, ShieldAlert, Upload } from 'lucide-react';
import { call, describeError } from './api';
import { Badge, useChartTheme } from './console-ui';

const ZERO_UUID = '00000000-0000-4000-8000-000000000000';
const PAID_PLANS: readonly { slug: PaidPlan; productSlug: string }[] = [
  { slug: 'starter', productSlug: 'embed' },
  { slug: 'growth', productSlug: 'embed' },
  { slug: 'atlas', productSlug: 'atlas' },
  { slug: 'all', productSlug: 'suite' },
];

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
  const searchParams = useSearchParams();
  const canManage = role === 'owner' || role === 'admin';
  const [summary, setSummary] = useState<BillingSummaryData | null>(null);
  const [usage, setUsage] = useState<UsageDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activePay, setActivePay] = useState<CreatePaymentRequestResponse | null>(null);
  const [creatingPlan, setCreatingPlan] = useState<string | null>(null);
  const [utr, setUtr] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const autoStartedRef = useRef(false);

  const reload = useCallback(() => {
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

  const startUpiPayment = useCallback(
    async (productSlug: string, plan: string) => {
      setCreatingPlan(plan);
      setError(null);
      setNotice(null);
      const res = await call('/api/v1/billing/requests', {
        method: 'POST',
        body: { workspaceId, productSlug, plan, periodMonths: 1 },
        schema: CreatePaymentRequestResponseSchema,
      });
      setCreatingPlan(null);
      if (!res.ok) {
        setError(describeError(res.error));
        return;
      }
      setActivePay(res.data);
      setUtr('');
      setProofFile(null);
      reload();
    },
    [workspaceId, reload],
  );

  useEffect(() => {
    if (autoStartedRef.current || !summary || !canManage || !summary.upiConfigured) return;
    const rawUpgrade = searchParams.get('upgrade')?.trim();
    if (!rawUpgrade) return;
    const [prod, plan] = rawUpgrade.split(':');
    if (!prod || !plan || plan === 'free') return;
    autoStartedRef.current = true;
    const ac = new AbortController();
    void (async () => {
      const res = await call('/api/v1/billing/requests', {
        method: 'POST',
        body: { workspaceId, productSlug: prod, plan, periodMonths: 1 },
        schema: CreatePaymentRequestResponseSchema,
        signal: ac.signal,
      });
      if (ac.signal.aborted) return;
      if (!res.ok) {
        setError(describeError(res.error));
        return;
      }
      setActivePay(res.data);
      setUtr('');
      setProofFile(null);
      reload();
    })();
    return () => ac.abort();
  }, [workspaceId, summary, canManage, searchParams, reload]);

  const handleSubmitProof = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activePay) return;
    const utrParsed = UtrSchema.safeParse(utr);
    if (!utrParsed.success) {
      setError(utrParsed.error.issues[0]?.message ?? 'Enter the 12-digit UTR.');
      return;
    }
    if (!proofFile) {
      setError('Upload a JPG, PNG, or PDF screenshot of your UPI payment.');
      return;
    }

    setSubmittingProof(true);
    setError(null);
    setNotice(null);

    const fd = new FormData();
    fd.append('utr', utrParsed.data);
    fd.append('proof', proofFile);

    try {
      const response = await fetch(`/api/v1/billing/requests/${encodeURIComponent(activePay.request.id)}/proof`, {
        method: 'POST',
        body: fd,
      });
      const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!response.ok) {
        const err = json?.error as { message?: string } | undefined;
        setError(err?.message ?? 'Failed to upload payment proof.');
        setSubmittingProof(false);
        return;
      }
      const parsed = PaymentRequestDtoSchema.safeParse(json);
      if (!parsed.success) {
        setError('Unexpected response from server.');
        setSubmittingProof(false);
        return;
      }
      setSubmittingProof(false);
      setActivePay(null);
      setNotice('Payment under review, usually within 24 hours. We emailed you a confirmation.');
      reload();
    } catch {
      setSubmittingProof(false);
      setError('Network error while uploading payment proof.');
    }
  };

  const queryChartSpec = useMemo(
    () => makeSeriesSpec('usage-queries', 'Embed queries (30d)', 'bar', ['queries', 'cache_hits']),
    [],
  );
  const mavChartSpec = useMemo(
    () => makeSeriesSpec('usage-mav', 'Daily active embed viewers (30d)', 'line', ['mav']),
    [],
  );
  const kpiQueriesSpec = useMemo(() => makeKpiSpec('kpi-q', 'Queries (30d)', 'q', 'number'), []);
  const kpiHitSpec = useMemo(() => makeKpiSpec('kpi-hit', 'Cache hit rate', 'hit', 'percent', 1), []);
  const kpiLatSpec = useMemo(() => makeKpiSpec('kpi-lat', 'p95 query latency (ms)', 'lat', 'number', 1), []);
  const kpiMavSpec = useMemo(() => makeKpiSpec('kpi-mav', 'Monthly Active Viewers', 'mav', 'number'), []);

  const sub = summary?.subscription;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-h1 font-semibold tracking-tight text-foreground">Billing &amp; Usage</h1>
        <p className="mt-1 text-small text-muted-foreground">
          Manage your INR workspace plan with UPI, check active subscription periods, and inspect live usage.
        </p>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-small text-danger">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="rounded-lg border border-success/40 bg-success/10 p-4 text-small text-foreground">
          {notice}
        </div>
      ) : null}

      {!canManage ? (
        <div role="note" className="flex gap-3 rounded-lg border bg-card p-4">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
          <p className="text-small text-muted-foreground">
            Only workspace owners and admins can start or renew UPI payments. You can still inspect live quota usage below.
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
                <Badge tone={sub.status === 'active' ? 'ok' : sub.status === 'grace' ? 'neutral' : 'bad'}>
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
            {sub?.currentPeriodEnd ? (
              <p className="mt-1 text-small text-muted-foreground">
                {sub.source === 'razorpay_legacy' ? 'Legacy subscription access until ' : 'Current period ends '}
                {new Date(sub.currentPeriodEnd).toLocaleDateString('en-IN')}.
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-base font-semibold text-foreground">Available plans (INR / month via UPI)</h2>
        {summary && !summary.upiConfigured ? (
          <p className="mb-3 text-small text-muted-foreground">
            UPI checkout is not configured in this environment yet. Set <code className="mx-1 font-mono">NOESIS_UPI_VPA</code>{' '}
            and <code className="mx-1 font-mono">NOESIS_UPI_PAYEE_NAME</code>.
          </p>
        ) : null}
        {summary && summary.upiConfigured && !summary.mailConfigured ? (
          <p className="mb-3 text-small text-muted-foreground">
            UPI QR is active, but <code className="mx-1 font-mono">NOESIS_SMTP_HOST</code> is unset — proof submission
            requires SMTP mail configuration.
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PAID_PLANS.map(({ slug, productSlug }) => {
            const p = PLAN_DEFINITIONS[slug];
            const isCurrent = summary?.plan === slug && sub?.status === 'active';
            return (
              <div key={slug} className="flex flex-col justify-between rounded-lg border bg-card p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-medium text-foreground">{p.name}</h3>
                    {isCurrent ? <Badge tone="ok">Active</Badge> : null}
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
                  <div className="mt-4">
                    <Button
                      type="button"
                      variant={isCurrent ? 'outline' : 'default'}
                      size="sm"
                      className="w-full"
                      disabled={creatingPlan !== null || !summary?.upiConfigured}
                      onClick={() => void startUpiPayment(productSlug, slug)}
                    >
                      <QrCode aria-hidden="true" className="mr-1.5 size-4" />
                      {creatingPlan === slug
                        ? 'Preparing QR…'
                        : isCurrent
                          ? 'Renew / extend via UPI'
                          : 'Pay with UPI'}
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {canManage && summary?.testPlanEnabled ? (
          <div className="mt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={creatingPlan !== null || !summary.upiConfigured}
              onClick={() => void startUpiPayment('embed', 'test_1inr')}
            >
              {creatingPlan === 'test_1inr' ? 'Preparing ₹1 test…' : 'Run ₹1 UPI verification test'}
            </Button>
          </div>
        ) : null}
      </div>

      {activePay ? (
        <div data-testid="upi-pay-panel" className="rounded-lg border bg-card p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Pay with UPI — {activePay.request.planName} ({inr(activePay.request.amountInr)})
              </h3>
              <p className="mt-1 text-small text-muted-foreground">
                Scan the QR or open your UPI app. Put reference <code className="font-mono font-semibold">{activePay.request.reference}</code>{' '}
                in the payment note, then submit your 12-digit UTR and payment proof.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setActivePay(null)}>
              Close
            </Button>
          </div>

          <div className="grid gap-6 md:grid-cols-[220px_1fr]">
            <div className="flex flex-col items-center gap-3">
              <Image
                unoptimized
                src={`data:image/svg+xml;utf8,${encodeURIComponent(activePay.qrSvg)}`}
                alt={`UPI QR code for ${activePay.request.reference}`}
                width={192}
                height={192}
                className="size-48 rounded-lg border bg-background p-2"
              />
              <a
                href={activePay.upiUri}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background px-3 text-small font-medium hover:bg-muted"
              >
                <ExternalLink aria-hidden="true" className="size-3.5" />
                Open UPI app
              </a>
            </div>

            <form onSubmit={(e) => void handleSubmitProof(e)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border bg-muted/40 p-3 text-small">
                  <span className="text-caption text-muted-foreground">Payee UPI ID</span>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="font-mono text-foreground">{activePay.vpa}</code>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(activePay.vpa);
                        setCopiedVpa(true);
                        setTimeout(() => setCopiedVpa(false), 1500);
                      }}
                    >
                      {copiedVpa ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    </Button>
                  </div>
                </div>

                <div className="rounded-md border bg-muted/40 p-3 text-small">
                  <span className="text-caption text-muted-foreground">Payment reference (note)</span>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="font-mono font-semibold text-foreground">{activePay.request.reference}</code>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(activePay.request.reference);
                        setCopiedRef(true);
                        setTimeout(() => setCopiedRef(false), 1500);
                      }}
                    >
                      {copiedRef ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-small">
                  <span className="font-medium text-foreground">12-digit UTR / transaction ID</span>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    pattern="\d{12}"
                    maxLength={12}
                    value={utr}
                    onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    placeholder="412345678901"
                    className="h-9 w-full rounded-md border border-border bg-background px-3 font-mono text-small"
                  />
                </label>

                <label className="block space-y-1 text-small">
                  <span className="font-medium text-foreground">Proof screenshot / PDF (JPG, PNG, PDF ≤ 5 MB)</span>
                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,application/pdf"
                    onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-small text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-small file:font-medium"
                  />
                </label>
              </div>

              <Button type="submit" disabled={submittingProof}>
                <Upload aria-hidden="true" className="mr-1.5 size-4" />
                {submittingProof ? 'Submitting proof…' : 'Submit proof for verification'}
              </Button>
            </form>
          </div>
        </div>
      ) : null}

      {summary && summary.paymentRequests.length > 0 ? (
        <div className="rounded-lg border bg-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-foreground">Recent UPI payment requests</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-small">
              <thead className="border-b text-caption uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Reference</th>
                  <th className="py-2 pr-4 font-medium">Plan</th>
                  <th className="py-2 pr-4 font-medium">Amount</th>
                  <th className="py-2 pr-4 font-medium">UTR</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {summary.paymentRequests.map((req) => (
                  <tr key={req.id}>
                    <td className="py-2 pr-4 font-mono">{req.reference}</td>
                    <td className="py-2 pr-4">{req.planName}</td>
                    <td className="py-2 pr-4 font-mono">{inr(req.amountInr)}</td>
                    <td className="py-2 pr-4 font-mono">{req.utr ?? '—'}</td>
                    <td className="py-2 pr-4">
                      <Badge
                        tone={
                          req.status === 'approved'
                            ? 'ok'
                            : req.status === 'rejected' || req.status === 'expired'
                              ? 'bad'
                              : 'neutral'
                        }
                      >
                        {req.status}
                      </Badge>
                    </td>
                    <td className="py-2 text-muted-foreground">
                      {req.status === 'submitted'
                        ? 'Payment under review, usually within 24 hours'
                        : req.decisionReason ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {usage ? (
        <div className="space-y-4">
          <h2 className="text-base font-semibold text-foreground">Last 30 days telemetry</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="h-36 rounded-lg border bg-card p-3">
              <NoesisChart spec={kpiQueriesSpec} result={kpiResult('q', 'Queries (30d)', usage.kpis.queries30d)} theme={theme} />
            </div>
            <div className="h-36 rounded-lg border bg-card p-3">
              <NoesisChart spec={kpiHitSpec} result={kpiResult('hit', 'Cache hit rate', usage.kpis.cacheHitPct / 100)} theme={theme} />
            </div>
            <div className="h-36 rounded-lg border bg-card p-3">
              <NoesisChart spec={kpiLatSpec} result={kpiResult('lat', 'p95 query latency (ms)', usage.kpis.p95LatencyMs)} theme={theme} />
            </div>
            <div className="h-36 rounded-lg border bg-card p-3">
              <NoesisChart spec={kpiMavSpec} result={kpiResult('mav', 'Monthly Active Viewers', usage.kpis.mavMonth)} theme={theme} />
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="h-72 rounded-lg border bg-card p-3">
              <NoesisChart spec={queryChartSpec} result={usage.dailyQueries} theme={theme} />
            </div>
            <div className="h-72 rounded-lg border bg-card p-3">
              <NoesisChart spec={mavChartSpec} result={usage.dailyMav} theme={theme} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
