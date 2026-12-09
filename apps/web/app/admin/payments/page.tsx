import Link from 'next/link';
import { requirePlatformAdmin } from '@noesis/auth';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { listAdminPaymentRequests } from '../../../lib/server/billing/upi-payments';

export const dynamic = 'force-dynamic';

type Search = Promise<{ decided?: string | string[]; ref?: string | string[] }>;

function first(v: string | string[] | undefined): string | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Search }) {
  await requirePlatformAdmin('/admin/payments');
  const sp = await searchParams;
  const decided = first(sp.decided);
  const decidedRef = first(sp.ref);
  const requests = await listAdminPaymentRequests();

  const submitted = requests.filter((r) => r.status === 'submitted');
  const history = requests.filter((r) => r.status !== 'submitted');

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <ProductLockup slug="embed" name="Embed" family="data" size="sm" />
            <span aria-hidden="true" className="text-muted-foreground">/</span>
            <span className="text-sm font-medium text-foreground">UPI Payment Approvals</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/app/waitlist" className="text-sm text-muted-foreground hover:text-foreground">
              Waitlist
            </Link>
            <Link href="/app" className="text-sm text-muted-foreground hover:text-foreground">
              Console
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-h1 font-semibold">UPI payment approvals</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review submitted UPI proofs and approve or reject workspace subscriptions.
          </p>
        </div>

        {decided ? (
          <div role="status" className="rounded-lg border border-border bg-card p-4 text-sm">
            Payment {decidedRef ? <code>{decidedRef}</code> : ''} marked <strong>{decided}</strong>.
          </div>
        ) : null}

        <section className="space-y-4">
          <h2 className="text-h2 font-medium">Awaiting review ({submitted.length})</h2>
          {submitted.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
              No submitted payment requests waiting for review.
            </div>
          ) : (
            <div className="space-y-4">
              {submitted.map((r) => (
                <div key={r.id} className="rounded-xl border border-border bg-card p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 text-sm">
                      <p className="font-mono text-base font-semibold">
                        {r.reference} · ₹{r.amountInr.toLocaleString('en-IN')}
                      </p>
                      <p className="text-muted-foreground">
                        {r.workspaceName} · {r.customerEmail} · {r.productSlug} / {r.planName} ({r.periodMonths} mo)
                      </p>
                      <p className="font-mono text-caption text-muted-foreground">
                        UTR: {r.utr ?? '—'} · Submitted: {r.submittedAt ? r.submittedAt.slice(0, 19).replace('T', ' ') : '—'}
                      </p>
                    </div>
                    {r.hasProof ? (
                      <a
                        href={`/api/admin/payments/${r.id}/proof`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
                      >
                        Open proof file
                      </a>
                    ) : null}
                  </div>

                  <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
                    <form action="/api/admin/payments/decide" method="post" className="flex items-end">
                      <input type="hidden" name="requestId" value={r.id} />
                      <input type="hidden" name="decision" value="approve" />
                      <button
                        type="submit"
                        className="inline-flex h-9 items-center justify-center rounded-md bg-success px-4 text-sm font-medium text-success-foreground hover:opacity-90"
                      >
                        Approve &amp; activate
                      </button>
                    </form>

                    <form action="/api/admin/payments/decide" method="post" className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="requestId" value={r.id} />
                      <input type="hidden" name="decision" value="reject" />
                      <input
                        type="text"
                        name="reason"
                        required
                        placeholder="Rejection reason (required)"
                        className="h-9 min-w-52 flex-1 rounded-md border border-border bg-background px-3 text-sm"
                      />
                      <button
                        type="submit"
                        className="inline-flex h-9 items-center justify-center rounded-md bg-danger px-4 text-sm font-medium text-danger-foreground hover:opacity-90"
                      >
                        Reject
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-h2 font-medium">Recent requests ({history.length})</h2>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-border text-caption uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Reference</th>
                  <th className="px-4 py-2.5 font-medium">Workspace</th>
                  <th className="px-4 py-2.5 font-medium">Plan</th>
                  <th className="px-4 py-2.5 font-medium">Amount</th>
                  <th className="px-4 py-2.5 font-medium">UTR</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-caption">{r.reference}</td>
                    <td className="px-4 py-2.5">{r.workspaceName}</td>
                    <td className="px-4 py-2.5">{r.productSlug} / {r.planName}</td>
                    <td className="px-4 py-2.5 font-mono">₹{r.amountInr.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-2.5 font-mono text-caption">{r.utr ?? '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-caption">{r.status}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{r.decisionReason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

