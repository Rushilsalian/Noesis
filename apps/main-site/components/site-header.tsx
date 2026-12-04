import Link from 'next/link';
import { Menu } from 'lucide-react';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { cn } from '@noesis/ui/lib/cn';
import { NoesisMark } from './logo';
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
  'inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';

const consoleClass =
  'inline-flex h-9 items-center justify-center rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90';

/**
 * Site header. Always the dark scheme (`.dark` scope) so it reads as one band with the dark page heroes.
 * The theme toggle sets the scheme of the page below it.
 */
export function SiteHeader() {
  return (
    <header className="dark sticky top-0 z-30 border-b border-border bg-background/90 text-foreground backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 rounded-md pr-1 text-lg font-semibold tracking-tight"
        >
          <NoesisMark />
          Noesis
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={linkClass}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <a href={webAppLinks.console} className={cn(consoleClass, 'hidden lg:inline-flex')}>
            Open console
          </a>
          <details className="relative lg:hidden">
            <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-2 rounded-md border border-border px-2.5 text-sm font-medium sm:px-3 [&::-webkit-details-marker]:hidden">
              <Menu aria-hidden="true" className="size-4" />
              <span className="sr-only sm:not-sr-only">Menu</span>
            </summary>
            <nav
              aria-label="Mobile"
              className="absolute right-0 z-10 mt-2 flex w-60 flex-col gap-1 rounded-lg border border-border bg-popover p-2 shadow-lg"
            >
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className={linkClass}>
                  {n.label}
                </Link>
              ))}
              <a href={webAppLinks.console} className={cn(consoleClass, 'mt-1')}>
                Open console
              </a>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
