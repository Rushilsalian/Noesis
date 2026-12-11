'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Check, Copy, ExternalLink, QrCode, Upload } from 'lucide-react';
import {
  ApiError,
  CreatePaymentRequestResponseSchema,
  PaymentRequestDtoSchema,
  UtrSchema,
  type CreatePaymentRequestResponse,
  type LineageSubscriptionState,
  type PaymentRequestDto,
} from '@noesis/shared';
import { Badge } from '@noesis/ui/components/badge';
import { Button } from '@noesis/ui/components/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@noesis/ui/components/table';
import { formatInr, lineagePlans } from '../../../../components/plan-table';

interface Props {
  workspaceId: string;
  currentPlan: string;
  currentStatus: LineageSubscriptionState;
  upiConfigured: boolean;
  mailConfigured: boolean;
  requests: PaymentRequestDto[];
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body: unknown = await res.json().catch(() => null);
  const parsed = ApiError.safeParse(body);
  return parsed.success ? parsed.data.error.message : fallback;
}

/** Upgrade and renew through the manual UPI flow: request, QR, then UTR and proof upload. The price is never sent. */
export function BillingPanel({ workspaceId, currentPlan, currentStatus, upiConfigured, mailConfigured, requests }: Props): ReactNode {
  const router = useRouter();
  const [activePay, setActivePay] = useState<CreatePaymentRequestResponse | null>(null);
  const [creatingPlan, setCreatingPlan] = useState<string | null>(null);
  const [utr, setUtr] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState<'vpa' | 'ref' | null>(null);

  const paidPlans = lineagePlans().filter((p) => p.monthlyInr > 0);
  const hasOpenRequest = requests.some((r) => r.status === 'pending' || r.status === 'submitted');

  async function start(plan: string): Promise<void> {
    setCreatingPlan(plan);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/v1/billing/requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // Only identifiers: the amount is computed on the server from the plan catalog.
        body: JSON.stringify({ workspaceId, productSlug: 'lineage', plan, periodMonths: 1 }),
      });
      if (!res.ok) {
        setError(await errorMessage(res, 'Could not start the payment.'));
        return;
      }
      const parsed = CreatePaymentRequestResponseSchema.safeParse(await res.json().catch(() => null));
      if (!parsed.success) {
        setError('Unexpected response from the server.');
        return;
      }
      setActivePay(parsed.data);
      setUtr('');
      setProofFile(null);
      router.refresh();
    } catch {
      setError('Network error. Try again.');
    } finally {
      setCreatingPlan(null);
    }
  }

  async function submitProof(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!activePay) return;
    const utrParsed = UtrSchema.safeParse(utr);
    if (!utrParsed.success) {
      setError(utrParsed.error.issues[0]?.message ?? 'Enter the 12-digit UTR.');
      return;
    }
    if (!proofFile) {
      setError('Upload a JPG, PNG or PDF screenshot of your UPI payment.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const fd = new FormData();
    fd.append('utr', utrParsed.data);
    fd.append('proof', proofFile);
    try {
      const res = await fetch(`/api/v1/billing/requests/${encodeURIComponent(activePay.request.id)}/proof`, {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) {
        setError(await errorMessage(res, 'Failed to upload payment proof.'));
        return;
      }
      const parsed = PaymentRequestDtoSchema.safeParse(await res.json().catch(() => null));
      if (!parsed.success) {
        setError('Unexpected response from the server.');
        return;
      }
      setActivePay(null);
      setNotice('Payment under review, usually within 24 hours. We emailed you a confirmation.');
      router.refresh();
    } catch {
      setError('Network error while uploading payment proof.');
    } finally {
      setSubmitting(false);
    }
  }

  function copy(text: string, which: 'vpa' | 'ref'): void {
    void navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <div className="space-y-6">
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

      <section aria-labelledby="upgrade-heading" className="space-y-3">
        <h3 id="upgrade-heading" className="text-base font-semibold text-foreground">
          Upgrade or renew (INR per month, by UPI)
        </h3>
        {!upiConfigured ? (
          <p className="text-small text-muted-foreground">UPI checkout is not configured in this environment yet.</p>
        ) : null}
        {upiConfigured && !mailConfigured ? (
          <p className="text-small text-muted-foreground">
            UPI is active, but outgoing email is not configured, so proof submission is unavailable.
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {paidPlans.map((p) => {
            const isCurrent = currentPlan === p.slug && (currentStatus === 'active' || currentStatus === 'grace');
            return (
              <div key={p.slug} className="flex flex-col justify-between rounded-lg border bg-card p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-medium text-foreground">{p.name}</h4>
                    {isCurrent ? <Badge variant="outline">Current</Badge> : null}
                  </div>
                  <p className="mt-1 text-lg font-semibold text-foreground">
                    {formatInr(p.monthlyInr)}
                    <span className="text-small font-normal text-muted-foreground">/month</span>
                  </p>
                  <p className="mt-2 text-small text-muted-foreground">{p.tagline}</p>
                </div>
                <Button
                  type="button"
                  className="mt-4 w-full"
                  variant={isCurrent ? 'outline' : 'default'}
                  size="sm"
                  disabled={creatingPlan !== null || !upiConfigured}
                  onClick={() => void start(p.slug)}
                >
                  <QrCode aria-hidden="true" />
                  {creatingPlan === p.slug ? 'Preparing QR…' : isCurrent ? 'Renew via UPI' : 'Pay with UPI'}
                </Button>
              </div>
            );
          })}
        </div>
        {hasOpenRequest && !activePay ? (
          <p className="text-small text-muted-foreground">
            You have a payment request in progress. Starting a new one does not cancel it.
          </p>
        ) : null}
      </section>

      {activePay ? (
        <section data-testid="upi-pay-panel" className="space-y-5 rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Pay with UPI: {activePay.request.planName} ({formatInr(activePay.request.amountInr)})
              </h3>
              <p className="mt-1 text-small text-muted-foreground">
                Scan the QR or open your UPI app. Put reference{' '}
                <code className="font-mono font-semibold">{activePay.request.reference}</code> in the payment note,
                then submit your 12-digit UTR and payment proof.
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
            <form onSubmit={(e) => void submitProof(e)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border bg-muted/40 p-3 text-small">
                  <span className="text-caption text-muted-foreground">Payee UPI ID</span>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="font-mono text-foreground">{activePay.vpa}</code>
                    <Button type="button" variant="ghost" size="sm" aria-label="Copy UPI ID" onClick={() => copy(activePay.vpa, 'vpa')}>
                      {copied === 'vpa' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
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
                      aria-label="Copy payment reference"
                      onClick={() => copy(activePay.request.reference, 'ref')}
                    >
                      {copied === 'ref' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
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
                  <span className="font-medium text-foreground">Proof screenshot or PDF (JPG, PNG, PDF, 5 MB max)</span>
                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,application/pdf"
                    onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-small text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-small file:font-medium"
                  />
                </label>
              </div>
              <Button type="submit" disabled={submitting}>
                <Upload aria-hidden="true" />
                {submitting ? 'Submitting proof…' : 'Submit proof for verification'}
              </Button>
            </form>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="history-heading" className="space-y-3">
        <h3 id="history-heading" className="text-base font-semibold text-foreground">
          Payment history
        </h3>
        {requests.length === 0 ? (
          <p className="text-small text-muted-foreground">No payments yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Reference</TableHead>
                  <TableHead scope="col">Plan</TableHead>
                  <TableHead scope="col">Amount</TableHead>
                  <TableHead scope="col">UTR</TableHead>
                  <TableHead scope="col">Status</TableHead>
                  <TableHead scope="col">Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono">{r.reference}</TableCell>
                    <TableCell>{r.planName}</TableCell>
                    <TableCell className="font-mono">{formatInr(r.amountInr)}</TableCell>
                    <TableCell className="font-mono">{r.utr ?? '-'}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{r.status}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.status === 'submitted' ? 'Payment under review, usually within 24 hours' : r.decisionReason ?? '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
