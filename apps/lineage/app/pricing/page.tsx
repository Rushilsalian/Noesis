import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppBrandFooter, DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { buttonVariants } from '@noesis/ui/components/button';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { Brand } from '../../components/brand';
import { formatInr, lineagePlans, PlanTable } from '../../components/plan-table';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'The Lineage CLI, MCP server and VS Code extension are free and open source. Hosted scans and stored history are paid per workspace.',
};

export default function PricingPage(): ReactNode {
  const plans = lineagePlans();
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-3">
            <Link href="/" className="text-caption text-muted-foreground hover:text-foreground">
              Viewer
            </Link>
            <a href={`${DEFAULT_STUDIO_URL}/products`} className="hidden text-caption text-muted-foreground hover:text-foreground sm:inline-flex">
              All Noesis products
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6">
        <div className="space-y-3">
          <h1 className="text-h1 text-foreground">Lineage pricing</h1>
          <p className="max-w-prose text-muted-foreground">
            The Lineage CLI, the MCP server and the VS Code extension are free and open source (Apache-2.0), and always
            will be. Opening a lineage file here, comparing two files in your browser and sharing a report from the CLI
            need no plan and no account.
          </p>
          <p className="max-w-prose text-muted-foreground">
            Plans apply per workspace and cover hosted scans, saved datasources, stored scan history, comparing stored
            scans and private workspace reports. Pay in INR by UPI; a plan is active once we verify your payment.
          </p>
        </div>

        <section aria-labelledby="plans-heading" className="space-y-4">
          <h2 id="plans-heading" className="text-h3 text-foreground">
            Plans
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {plans.map((p) => (
              <div key={p.slug} className="flex flex-col rounded-lg border bg-card p-4">
                <h3 className="font-medium text-foreground">{p.name}</h3>
                <p className="mt-1 text-lg font-semibold text-foreground">
                  {formatInr(p.monthlyInr)}
                  {p.monthlyInr > 0 ? <span className="text-small font-normal text-muted-foreground">/month</span> : null}
                </p>
                <p className="mt-2 text-small text-muted-foreground">{p.tagline}</p>
                <ul className="mt-3 list-disc space-y-1 pl-4 text-small text-muted-foreground">
                  {p.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <PlanTable />
        </section>

        <section className="flex flex-wrap items-center gap-3">
          <Link href="/w" className={buttonVariants({ variant: 'default' })}>
            Open your workspace
          </Link>
          <p className="text-small text-muted-foreground">
            Sign in with an email code, create a free workspace, then upgrade from its billing page.
          </p>
        </section>
      </main>
      <AppBrandFooter productName="Lineage" />
    </div>
  );
}
