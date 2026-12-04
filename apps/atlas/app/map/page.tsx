import Link from 'next/link';
import { redirect } from 'next/navigation';
import { preconnect, preload } from 'react-dom';
import { createServerSupabase } from '@noesis/db/server';
import { defaultAtlasRange } from '@noesis/shared';
import { AtlasApp } from '../../components/atlas/atlas-app';
import { EmptyState, NotEnabledState } from '../../components/atlas/states';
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
    <main className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col gap-4 px-4 py-4 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Noesis Atlas</h1>
          {workspaces.length > 0 ? (
            <nav aria-label="Workspaces">
              <ul className="flex flex-wrap gap-2">
                {workspaces.map((w) => (
                  <li key={w.id}>
                    <Link
                      href={`/map?ws=${encodeURIComponent(w.slug)}`}
                      aria-current={selected?.id === w.id ? 'page' : undefined}
                      className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm aria-[current=page]:border-primary aria-[current=page]:font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {w.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
        <form action="/auth/sign-out" method="post">
          <button
            type="submit"
            className="min-h-11 rounded-md border border-border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Sign out
          </button>
        </form>
      </header>

      {wsError ? (
        <div role="alert" className="rounded-md border border-danger p-4 text-sm">
          Your workspaces could not be loaded. Reload the page to try again.
        </div>
      ) : workspaces.length === 0 ? (
        <EmptyState title="You are not a member of any workspace.">Ask a workspace owner to invite you.</EmptyState>
      ) : !selected ? (
        <EmptyState title="That workspace was not found.">Pick one of your workspaces above.</EmptyState>
      ) : (
        initial.status === 'not_enabled' ? (
          <NotEnabledState />
        ) : (
          <AtlasApp
            key={selected.id}
            workspaceId={selected.id}
            workspaceName={selected.name}
            initialRange={range}
            initial={initial.status === 'ok' ? initial.data : null}
          />
        )
      )}
    </main>
  );
}
