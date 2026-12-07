import Link from 'next/link';
import { redirect } from 'next/navigation';
import { preconnect, preload } from 'react-dom';
import { createServerSupabase } from '@noesis/db/server';
import { defaultAtlasRange } from '@noesis/shared';
import { LogOut } from 'lucide-react';
import { DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { Button } from '@noesis/ui/components/button';
import { AppShell } from '@noesis/ui/layout/app-shell';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { AtlasApp } from '../../components/atlas/atlas-app';
import { EmptyState, ErrorState, NotEnabledState } from '../../components/atlas/states';
import { Brand } from '../../components/brand';
import { loadInitialAtlas, type InitialResult } from '../../lib/server/initial-data';

export const dynamic = 'force-dynamic';

interface Props {
  searchParams: Promise<{ ws?: string | string[] }>;
}

const TILES_ORIGIN = 'https://tiles.openfreemap.org';
// Must match STYLE_URL in map-view.tsx so the preloaded response is reused by MapLibre's fetch.
const STYLE_URL = `${TILES_ORIGIN}/styles/liberty`;

export default async function MapPage({ searchParams }: Props) {
  // Hints go out with the HTML head: connect to the tile host and start the style fetch before JS runs.
  preconnect(TILES_ORIGIN, { crossOrigin: 'anonymous' });
  preload(STYLE_URL, { as: 'fetch', crossOrigin: 'anonymous' });

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect('/sign-in?next=%2Fmap');

  const params = await searchParams;
  const wsParam = Array.isArray(params.ws) ? params.ws[0] : params.ws;

  // Session client: RLS returns only the workspaces this user belongs to.
  const { data: rows, error: wsError } = await supabase
    .from('noesis_workspaces')
    .select('id, name, slug')
    .order('name', { ascending: true });
  const workspaces = rows ?? [];
  const selected = wsParam ? workspaces.find((w) => w.slug === wsParam) : workspaces[0];

  // Same guard as the API routes (rate limit + access, concurrently); the client never gets data it
  // could not fetch itself, and the entitlement state comes from this server result.
  const range = defaultAtlasRange();
  const initial: InitialResult = selected
    ? await loadInitialAtlas(data.user.id, selected.id, range)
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
            <form action="/auth/sign-out" method="post">
              <Button type="submit" size="sm" variant="outline" aria-label="Sign out">
                <LogOut aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </form>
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
