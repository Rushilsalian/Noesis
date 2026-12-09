import Link from 'next/link';
import { requirePlatformAdmin } from '@noesis/auth';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { lookupAdminActionByToken } from '../../../../lib/server/billing/upi-payments';

export const dynamic = 'force-dynamic';

type Search = Promise<{ token?: string | string[] }>;

function first(v: string | string[] | undefined): string {
  const raw = Array.isArray(v) ? v[0] : v;
  return raw?.trim() ?? '';
}

export default async function AdminPaymentConfirmPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const token = first(sp.token);
  const returnPath = token ? `/admin/payments/confirm?token=${encodeURIComponent(token)}` : '/admin/payments';
  await requirePlatformAdmin(returnPath);

  const ctx = token ? await lookupAdminActionByToken(token) : { valid: false as const, reason: 'invalid' as const };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <ProductLockup slug="embed" name="Embed" family="data" size="sm" />
            <span aria-hidden="true" className="text-muted-foreground">/</span>
            <span className="text-sm font-medium">Confirm UPI decision</span>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main id="main" className="mx-auto max-w-xl px-4 py-12">
        {!ctx.valid || !ctx.request ? (
          <div className="rounded-xl border border-border bg-card p-6 space-y-4">
            <h1 className="text-h2 font-semibold">Link unavailable</h1>
            <p className="text-sm text-muted-foreground">
              {ctx.reason === 'used'
                ? 'This verification link has already been used.'
                : ctx.reason === 'expired'
                  ? 'This verification link has expired.'
                  : 'This verification link is invalid.'}
            </p>
            <Link href="/admin/payments" className="inline-block text-sm font-medium underline underline-offset-4">
              Go to payment approvals dashboard
            </Link>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card p-6 space-y-6">
            <div>
              <h1 className="text-h2 font-semibold">
                {ctx.action === 'approve' ? 'Confirm payment approval' : 'Confirm payment rejection'}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                No action has been taken yet. Review the details below and submit to confirm.
              </p>
            </div>

            <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm border-y border-border py-4">
              <dt className="text-muted-foreground">Reference</dt>
              <dd className="font-mono font-semibold">{ctx.request.reference}</dd>
              <dt className="text-muted-foreground">Workspace</dt>
              <dd>{ctx.workspaceName}</dd>
              <dt className="text-muted-foreground">Customer</dt>
              <dd className="font-mono text-caption">{ctx.customerEmail}</dd>
              <dt className="text-muted-foreground">Product &amp; plan</dt>
              <dd>
                {ctx.request.productSlug} — {ctx.request.planName} ({ctx.request.periodMonths} mo)
              </dd>
              <dt className="text-muted-foreground">Amount</dt>
              <dd className="font-mono font-semibold">₹{ctx.request.amountInr.toLocaleString('en-IN')}</dd>
              <dt className="text-muted-foreground">UTR</dt>
              <dd className="font-mono">{ctx.request.utr ?? '—'}</dd>
              <dt className="text-muted-foreground">Current status</dt>
              <dd className="font-mono">{ctx.request.status}</dd>
            </dl>

            <div className="flex flex-wrap gap-3">
              <a
                href={`/api/admin/payments/${ctx.request.id}/proof`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted"
              >
                Inspect uploaded proof
              </a>
            </div>

            {ctx.request.status !== 'submitted' ? (
              <p className="text-sm text-muted-foreground">
                This request is already <strong>{ctx.request.status}</strong>.
              </p>
            ) : (
              <form action="/api/admin/payments/decide" method="post" className="space-y-4">
                <input type="hidden" name="requestId" value={ctx.request.id} />
                <input type="hidden" name="decision" value={ctx.action} />
                <input type="hidden" name="actionToken" value={token} />
                {ctx.action === 'reject' ? (
                  <div className="space-y-1.5">
                    <label htmlFor="reason" className="block text-sm font-medium">
                      Rejection reason (emailed to customer)
                    </label>
                    <textarea
                      id="reason"
                      name="reason"
                      required
                      rows={3}
                      placeholder="e.g., UTR could not be matched or amount did not match."
                      className="w-full rounded-md border border-border bg-background p-2.5 text-sm"
                    />
                  </div>
                ) : null}
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    className={`inline-flex h-10 items-center justify-center rounded-md px-5 text-sm font-semibold ${
                      ctx.action === 'approve'
                        ? 'bg-success text-success-foreground'
                        : 'bg-danger text-danger-foreground'
                    }`}
                  >
                    {ctx.action === 'approve' ? 'Confirm approval & activate plan' : 'Confirm rejection'}
                  </button>
                  <Link href="/admin/payments" className="text-sm text-muted-foreground hover:text-foreground">
                    Cancel
                  </Link>
                </div>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

