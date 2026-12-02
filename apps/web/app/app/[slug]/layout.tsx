import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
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
  // RLS restricts this list to workspaces the user is a member of.
  const workspaces = await listMyWorkspaces();
  if (!workspaces.some((w) => w.slug === slug)) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-border px-4 py-3">
        <span className="font-semibold">Noesis</span>
        <WorkspaceSwitcher workspaces={workspaces} currentSlug={slug} />
        <WorkspaceNav slug={slug} />
        <form action="/auth/sign-out" method="post" className="ml-auto">
          <button type="submit" className="rounded-md border border-border px-3 py-1.5 text-sm">
            Sign out
          </button>
        </form>
      </header>
      <main className="flex flex-1 flex-col px-4 py-8">{children}</main>
    </div>
  );
}
