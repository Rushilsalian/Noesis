import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Database, KeyRound, LayoutDashboard, Table2, type LucideIcon } from 'lucide-react';
import { buttonVariants } from '@noesis/ui/components/button';
import { PageHeader } from '@noesis/ui/layout/page-header';
import { canEdit } from '../../../components/console/roles';
import { navItems, type NavItem } from '../../../components/console/nav-items';
import { listMyWorkspaces } from '../../../lib/server/workspaces-query';

interface Step {
  href: NavItem['href'];
  icon: LucideIcon;
  title: string;
  body: string;
  action: string;
}

const STEPS: readonly Step[] = [
  {
    href: 'datasources',
    icon: Database,
    title: 'Connect a datasource',
    body: 'Add a read-only connection, or start with the built-in demo data.',
    action: 'Open datasources',
  },
  {
    href: 'datasets',
    icon: Table2,
    title: 'Define a dataset',
    body: 'Pick a table, choose dimensions and measures, and set its tenant column.',
    action: 'Open datasets',
  },
  {
    href: 'dashboards',
    icon: LayoutDashboard,
    title: 'Build a dashboard',
    body: 'Arrange charts on a grid, then publish when it is ready.',
    action: 'Open dashboards',
  },
  {
    href: 'settings/embed',
    icon: KeyRound,
    title: 'Create an embed key',
    body: 'Allow your app origins and issue a key to embed the dashboard.',
    action: 'Open embed settings',
  },
];

export default async function WorkspacePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const workspace = (await listMyWorkspaces()).find((w) => w.slug === slug);
  if (!workspace) notFound();
  const allowed = new Set(navItems(canEdit(workspace.role)).map((i) => i.href));
  const steps = STEPS.filter((s) => allowed.has(s.href));

  return (
    <>
      <PageHeader
        title="Your workspace is ready"
        description={`${workspace.name} is ready for Embed. Connect a datasource, define a dataset, then build a dashboard.`}
      />
      <section aria-labelledby="getting-started">
        <h2 id="getting-started" className="mb-3 text-h3 text-foreground">
          Getting started
        </h2>
        <ol className="grid gap-3 sm:grid-cols-2" data-testid="workspace-quick-links">
          {steps.map((s, i) => (
            <li key={s.href} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-small text-muted-foreground"
                >
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <s.icon aria-hidden="true" className="size-4 text-muted-foreground" />
                    {s.title}
                  </h3>
                  <p className="mt-1 text-small text-muted-foreground">{s.body}</p>
                </div>
              </div>
              <Link
                href={`/app/${slug}/${s.href}`}
                className={`${buttonVariants({ variant: i === 0 ? 'default' : 'outline' })} self-start`}
              >
                {s.action}
                <ArrowRight aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
