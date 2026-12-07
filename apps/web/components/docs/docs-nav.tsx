'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const DOCS_NAV = [
  { href: '/docs/embed', label: 'Embed overview' },
  { href: '/docs/embed/quickstart', label: 'Quickstart' },
  { href: '/docs/embed/security', label: 'Security model' },
  { href: '/docs/embed/theming', label: 'Theming and locale' },
  { href: '/docs/embed/api', label: 'API reference' },
  { href: '/docs/embed/plans', label: 'Plans & quotas' },
  { href: '/docs/lineage', label: 'Noesis Lineage CLI' },
  { href: '/docs/atlas', label: 'Noesis Atlas' },
] as const;

export function DocsNav() {
  const pathname = usePathname().replace(/\/$/, '');
  return (
    <nav aria-label="Documentation">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Documentation</p>
      <ul className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
        {DOCS_NAV.map((item) => {
          const current = pathname === item.href;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={current ? 'page' : undefined}
                className={`block whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  current ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground'
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Previous and next pages, derived from the current path. */
export function DocsPager() {
  const pathname = usePathname().replace(/\/$/, '');
  const i = DOCS_NAV.findIndex((n) => n.href === pathname);
  if (i < 0) return null;
  const prev = DOCS_NAV[i - 1];
  const next = DOCS_NAV[i + 1];
  const cls =
    'group flex flex-1 flex-col gap-0.5 rounded-md border bg-card px-4 py-3 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
  return (
    <nav aria-label="Previous and next page" className="mt-14 flex flex-col gap-3 border-t pt-6 sm:flex-row">
      {prev ? (
        <Link href={prev.href} rel="prev" className={cls}>
          <span className="text-xs text-muted-foreground">Previous</span>
          <span className="text-sm font-medium">{prev.label}</span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
      {next ? (
        <Link href={next.href} rel="next" className={`${cls} sm:text-right`}>
          <span className="text-xs text-muted-foreground">Next</span>
          <span className="text-sm font-medium">{next.label}</span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" />
      )}
    </nav>
  );
}
