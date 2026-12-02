'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const ITEMS = [
  { href: 'datasources', label: 'Datasources' },
  { href: 'datasets', label: 'Datasets' },
  { href: 'dashboards', label: 'Dashboards' },
] as const;

export function WorkspaceNav({ slug }: { slug: string }): ReactNode {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Workspace"
      className="order-last flex w-full gap-4 overflow-x-auto sm:order-none sm:w-auto"
    >
      {ITEMS.map((item) => {
        const href = `/app/${slug}/${item.href}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={item.href}
            href={href}
            data-testid={`nav-${item.href}`}
            aria-current={active ? 'page' : undefined}
            className="whitespace-nowrap rounded px-1 py-0.5 text-sm text-muted hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
          >
            {item.label}
          </Link>
        );
      })}
      <span
        aria-disabled="true"
        title="Coming soon"
        className="cursor-not-allowed whitespace-nowrap px-1 py-0.5 text-sm text-muted"
      >
        Settings <span className="text-xs">(coming soon)</span>
      </span>
    </nav>
  );
}
