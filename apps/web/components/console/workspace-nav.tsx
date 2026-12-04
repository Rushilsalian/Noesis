'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { navItems } from './nav-items';

export function WorkspaceNav({ slug, editable }: { slug: string; editable: boolean }): ReactNode {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Workspace"
      className="order-last flex w-full gap-4 overflow-x-auto sm:order-none sm:w-auto"
    >
      {navItems(editable).map((item) => {
        const href = `/app/${slug}/${item.href}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={item.href}
            href={href}
            data-testid={`nav-${item.href.replace('/', '-')}`}
            aria-current={active ? 'page' : undefined}
            className="whitespace-nowrap rounded px-1 py-0.5 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
