import Link from 'next/link';
import { preconnect, preload } from 'react-dom';
import { requireUser } from '@noesis/auth';
import { defaultAtlasRange } from '@noesis/shared';
import { AccountMenu } from '@noesis/ui/brand/account-menu';
import { DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { Button } from '@noesis/ui/components/button';
import { AppShell } from '@noesis/ui/layout/app-shell';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { AtlasApp } from '../../components/atlas/atlas-app';
import { EmptyState, ErrorState, NotEnabledState } from '../../components/atlas/states';
import { Brand } from '../../components/brand';
import { listUserWorkspaces, loadInitialAtlas, type InitialResult } from '../../lib/server/initial-data';

export const dynamic = 'force-dynamic';

interface Props {
  searchParams: Promise<{ ws?: string | string[] }>;
}

const TILES_ORIGIN = 'https://tiles.openfreemap.org';
// Must match STYLE_URL in map-view.tsx so the preloaded response is reused by MapLibre's fetch.
const STYLE_URL = `${TILES_ORIGIN}/styles/liberty`;

export default async function MapPage({ searchParams }: Props) {
  preconnect(TILES_ORIGIN, { crossOrigin: 'anonymous' });
  preload(STYLE_URL, { as: 'fetch', crossOrigin: 'anonymous' });

  const user = await requireUser('/map');

  const params = await searchParams;
  const wsParam = Array.isArray(params.ws) ? params.ws[0] : params.ws;

  const { workspaces, error: wsError } = await listUserWorkspaces(user.id);

  const selected = wsParam ? workspaces.find((w) => w.slug === wsParam) : workspaces[0];

  const range = defaultAtlasRange();
  const initial: InitialResult = selected
    ? await loadInitialAtlas(user.id, selected.id, range)
    : { status: 'unavailable' };

  return (
    <AppShell
      fullBleed
      skipLinkLabel="Skip to map"
      header={
        <>
          <Brand as="h1" />
          <div className="ml-auto flex items-center gap-2">
            <a
              href={`${DEFAULT_STUDIO_URL}/products`}
              className="hidden text-caption text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              All Noesis products
            </a>
            <ThemeToggle />
            <AccountMenu email={user.email} name={user.name} />
          </div>
        </>
      }
    >
      {workspaces.length > 0 ? (
        <nav aria-label="Workspaces" className="border-b bg-card/60">
          <ul className="mx-auto flex max-w-[1600px] items-center gap-2 overflow-x-auto px-3 py-2 sm:px-4">
            {workspaces.map((w) => (
              <li key={w.id} className="shrink-0">
                <Button asChild size="sm" variant={selected?.id === w.id ? 'secondary' : 'outline'}>
                  <Link href={`/map?ws=${encodeURIComponent(w.slug)}`} aria-current={selected?.id === w.id ? 'page' : undefined}>
                    {w.name}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {wsError ? (
        <div className="mx-auto w-full max-w-3xl p-4">
          <ErrorState message="Your workspaces could not be loaded. Reload the page to try again." />
        </div>
      ) : workspaces.length === 0 ? (
        <div className="mx-auto w-full max-w-xl p-4 sm:p-8">
          <EmptyState title="You are not a member of any workspace.">Ask a workspace owner to invite you.</EmptyState>
        </div>
      ) : !selected ? (
        <div className="mx-auto w-full max-w-xl p-4 sm:p-8">
          <EmptyState title="That workspace was not found.">Pick one of your workspaces above.</EmptyState>
        </div>
      ) : initial.status === 'not_enabled' ? (
        <NotEnabledState />
      ) : (
        <AtlasApp
          key={selected.id}
          workspaceId={selected.id}
          workspaceName={selected.name}
          initialRange={range}
          initial={initial.status === 'ok' ? initial.data : null}
        />
      )}
    </AppShell>
  );
}
