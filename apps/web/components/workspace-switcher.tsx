import Link from 'next/link';
import type { MemberWorkspace } from '../lib/server/workspaces-query';

export function WorkspaceSwitcher({
  workspaces,
  currentSlug,
}: {
  workspaces: MemberWorkspace[];
  currentSlug: string;
}) {
  const current = workspaces.find((w) => w.slug === currentSlug);
  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-md border border-border px-3 py-1.5 text-sm font-medium">
        {current?.name ?? currentSlug} <span aria-hidden="true">▾</span>
      </summary>
      <ul className="absolute left-0 z-10 mt-1 min-w-52 rounded-md border border-border bg-background p-1 shadow-md">
        {workspaces.map((w) => (
          <li key={w.id}>
            <Link
              href={`/app/${w.slug}`}
              aria-current={w.slug === currentSlug ? 'page' : undefined}
              className="block rounded px-3 py-1.5 text-sm hover:bg-surface aria-[current=page]:font-semibold"
            >
              {w.name}
            </Link>
          </li>
        ))}
        <li className="mt-1 border-t border-border pt-1">
          <Link href="/app/new" className="block rounded px-3 py-1.5 text-sm hover:bg-surface">
            New workspace
          </Link>
        </li>
      </ul>
    </details>
  );
}
