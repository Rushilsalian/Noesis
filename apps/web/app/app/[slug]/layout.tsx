import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { getCurrentUser } from '@noesis/auth';
import { AccountMenu } from '@noesis/ui/brand/account-menu';
import { DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { AppShell } from '@noesis/ui/layout/app-shell';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { canEdit } from '../../../components/console/roles';
import { WorkspaceNav } from '../../../components/console/workspace-nav';
import { WorkspaceSwitcher } from '../../../components/workspace-switcher';
import { listMyWorkspaces } from '../../../lib/server/workspaces-query';

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [user, workspaces] = await Promise.all([getCurrentUser(), listMyWorkspaces()]);
  const current = workspaces.find((w) => w.slug === slug);
  if (!current) notFound();

  return (
    <AppShell
      navLabel="Workspace"
      sidebar={<WorkspaceNav slug={slug} editable={canEdit(current.role)} workspaceName={current.name} />}
      header={
        <>
          <Link
            href={`/app/${slug}`}
            prefetch={false}
            className="mr-1 inline-flex min-h-8 max-sm:hidden items-center rounded-md px-1 text-sm font-semibold tracking-tight text-foreground"
          >
            <ProductLockup slug="embed" name="Embed" family="data" size="sm" />
          </Link>
          <WorkspaceSwitcher workspaces={workspaces} currentSlug={slug} />
          <div className="ml-auto flex items-center gap-2">
            {user?.isPlatformAdmin ? (
              <Link
                href="/admin/payments"
                className="hidden text-caption font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
              >
                Admin payments
              </Link>
            ) : null}
            <a
              href={`${DEFAULT_STUDIO_URL}/products`}
              className="hidden text-caption text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
            >
              All Noesis products
            </a>
            <ThemeToggle />
            {user ? <AccountMenu email={user.email} name={user.name} /> : null}
          </div>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
