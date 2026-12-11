import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { getCurrentUser } from '@noesis/auth';
import { AccountMenu } from '@noesis/ui/brand/account-menu';
import { AppBrandFooter } from '@noesis/ui/brand/app-brand';
import { WorkspaceSwitcher } from '../../../components/workspace-switcher';
import { listMyWorkspaces } from '../../../lib/server/workspaces';
import { LineageHeader } from '../../lineage-header';

export const dynamic = 'force-dynamic';

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [user, workspaces] = await Promise.all([getCurrentUser(), listMyWorkspaces()]);
  // Non-members get a 404, the same as a workspace that does not exist.
  if (!workspaces.some((w) => w.slug === slug)) notFound();

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <LineageHeader
        actions={
          <>
            <WorkspaceSwitcher workspaces={workspaces} currentSlug={slug} />
            {user ? <AccountMenu email={user.email} name={user.name} /> : null}
          </>
        }
      />
      <main id="main" className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
      <AppBrandFooter productName="Lineage" />
    </div>
  );
}
