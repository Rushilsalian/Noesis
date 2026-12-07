import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createServerSupabase } from '@noesis/db/server';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import {
  isStudioWaitlistAdmin,
  listStudioWaitlistEntries,
  type WaitlistAdminRow,
} from '../../../lib/server/waitlist-admin';

export const dynamic = 'force-dynamic';

export default async function StudioWaitlistAdminPage() {
  const supabase = await createServerSupabase();
  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData.user) {
    redirect('/sign-in?next=/app/waitlist');
  }

  const { data: ownerRows } = await supabase
    .from('noesis_workspace_members')
    .select('workspace_id')
    .eq('user_id', userData.user.id)
    .eq('role', 'owner')
    .limit(1);

  const isOwner = Boolean(ownerRows && ownerRows.length > 0);
  if (!isStudioWaitlistAdmin(userData.user.email, isOwner)) {
    notFound();
  }

  const rows = await listStudioWaitlistEntries();
  const byProduct = new Map<string, WaitlistAdminRow[]>();
  for (const row of rows) {
    const list = byProduct.get(row.product_slug) ?? [];
    list.push(row);
    byProduct.set(row.product_slug, list);
  }
  const products = [...byProduct.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <ProductLockup slug="embed" name="Embed" family="data" size="sm" />
            <span aria-hidden="true" className="text-muted-foreground">/</span>
            <span className="text-sm font-medium text-foreground">Studio Waitlist</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/app" className="text-sm text-muted-foreground hover:text-foreground">
              Back to console
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-border pb-4">
          <div>
            <h1 className="text-h1 font-semibold">Early-access waitlist</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Server-rendered studio waitlist entries grouped by product ({rows.length} total).
            </p>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            No waitlist signups recorded yet.
          </div>
        ) : (
          <div className="space-y-8">
            {products.map(([slug, items]) => (
              <section key={slug} className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-3">
                  <h2 className="font-mono text-sm font-semibold uppercase tracking-wider text-foreground">{slug}</h2>
                  <span className="font-mono text-caption text-muted-foreground">{items.length} signup(s)</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="border-b border-border text-caption uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Email</th>
                        <th className="px-4 py-2.5 font-medium">Name</th>
                        <th className="px-4 py-2.5 font-medium">Company</th>
                        <th className="px-4 py-2.5 font-medium">Role</th>
                        <th className="px-4 py-2.5 font-medium">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-2.5 font-mono text-caption text-foreground">{item.email}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">{item.name ?? '—'}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">{item.company ?? '—'}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">{item.role ?? '—'}</td>
                          <td className="px-4 py-2.5 font-mono text-caption text-muted-foreground">
                            {item.created_at.slice(0, 10)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

