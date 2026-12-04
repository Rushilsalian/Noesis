'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import type { MemberWorkspace } from '../lib/server/workspaces-query';

const itemClass =
  'flex min-h-8 items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring';

/** Disclosure-based switcher (native details/summary): keyboard accessible, closes on Escape or outside click. */
export function WorkspaceSwitcher({
  workspaces,
  currentSlug,
}: {
  workspaces: MemberWorkspace[];
  currentSlug: string;
}) {
  const current = workspaces.find((w) => w.slug === currentSlug);
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (): void => {
      if (ref.current) ref.current.open = false;
    };
    const onPointer = (e: PointerEvent): void => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && ref.current?.open) {
        close();
        ref.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <details ref={ref} className="relative min-w-0">
      <summary
        className="flex min-h-8 max-w-36 cursor-pointer list-none items-center gap-2 rounded-md border bg-background px-2.5 py-1 text-sm font-medium text-foreground outline-none hover:bg-accent focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:max-w-64 [&::-webkit-details-marker]:hidden"
      >
        <span className="truncate">{current?.name ?? currentSlug}</span>
        <ChevronsUpDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      </summary>
      <ul
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a') && ref.current) ref.current.open = false;
        }}
        className="absolute left-0 z-50 mt-1 min-w-56 rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
      >
        {workspaces.map((w) => (
          <li key={w.id}>
            <Link
              href={`/app/${w.slug}`}
              aria-current={w.slug === currentSlug ? 'page' : undefined}
              className={`${itemClass} aria-[current=page]:font-medium`}
            >
              <span className="truncate">{w.name}</span>
              {w.slug === currentSlug ? <Check aria-hidden="true" className="ml-auto size-4" /> : null}
            </Link>
          </li>
        ))}
        <li className="mt-1 border-t pt-1">
          <Link href="/app/new" className={itemClass}>
            <Plus aria-hidden="true" className="size-4" />
            New workspace
          </Link>
        </li>
      </ul>
    </details>
  );
}
