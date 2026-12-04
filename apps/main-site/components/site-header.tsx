import Link from 'next/link';
import { webAppLinks } from '../lib/site-config';

const NAV = [
  { href: '/lineage', label: 'Lineage' },
  { href: '/embed', label: 'Embed' },
  { href: '/atlas', label: 'Atlas' },
  { href: '/gitql', label: 'GitQL' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
] as const;

const linkClass =
  'rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-card';

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="rounded-md px-1 text-lg font-semibold tracking-tight">
          Noesis
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={linkClass}>
              {n.label}
            </Link>
          ))}
          <a
            href={webAppLinks.console}
            className="ml-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
          >
            Open console
          </a>
        </nav>
        <details className="relative md:hidden">
          <summary className="cursor-pointer list-none rounded-md border border-border px-3 py-2 text-sm font-medium">
            Menu
          </summary>
          <nav
            aria-label="Mobile"
            className="absolute right-0 z-10 mt-2 flex w-56 flex-col gap-1 rounded-md border border-border bg-background p-2 shadow-lg"
          >
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={linkClass}>
                {n.label}
              </Link>
            ))}
            <a
              href={webAppLinks.console}
              className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
            >
              Open console
            </a>
          </nav>
        </details>
      </div>
    </header>
  );
}
