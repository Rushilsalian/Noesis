'use client';

import { useState, type MouseEvent, type ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { cn } from '../lib/cn';
import { Button } from '../components/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '../components/sheet';

export interface AppShellProps {
  /** Header content (brand, switchers, ThemeToggle). Rendered inside <header>. */
  header: ReactNode;
  /** Sidebar navigation (usually <Sidebar>). Shown at >= 1024 px, in a drawer below. */
  sidebar?: ReactNode;
  /** Accessible name of the navigation landmark. */
  navLabel?: string;
  skipLinkLabel?: string;
  /** Full-bleed main area (maps, canvases): no padding or max width. */
  fullBleed?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Product app frame: skip link, sticky <header>, <nav> sidebar (lg+) or Sheet drawer (< lg),
 * and <main id="main">.
 */
export function AppShell({
  header,
  sidebar,
  navLabel = 'Main',
  skipLinkLabel = 'Skip to content',
  fullBleed = false,
  className,
  children,
}: AppShellProps) {
  const [open, setOpen] = useState(false);
  // Close the drawer when a link inside it is followed.
  const closeOnLink = (e: MouseEvent<HTMLElement>): void => {
    if ((e.target as HTMLElement).closest('a[href]')) setOpen(false);
  };

  return (
    <div className={cn('flex min-h-dvh flex-col bg-background text-foreground', className)}>
      <a
        href="#main"
        className="sr-only rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >
        {skipLinkLabel}
      </a>
      <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b bg-card px-3">
        {sidebar ? (
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 gap-0 p-0">
              <SheetHeader className="sr-only">
                <SheetTitle>Navigation</SheetTitle>
                <SheetDescription>Site sections</SheetDescription>
              </SheetHeader>
              <nav aria-label={navLabel} className="h-full overflow-y-auto" onClick={closeOnLink}>
                {sidebar}
              </nav>
            </SheetContent>
          </Sheet>
        ) : null}
        {header}
      </header>
      <div className="flex min-h-0 flex-1">
        {sidebar ? (
          <nav
            aria-label={navLabel}
            className="sticky top-12 hidden h-[calc(100dvh-3rem)] w-60 shrink-0 overflow-y-auto border-r bg-card lg:block"
          >
            {sidebar}
          </nav>
        ) : null}
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            'min-w-0 flex-1 focus:outline-hidden',
            fullBleed ? 'relative' : 'mx-auto w-full max-w-6xl px-4 py-6 sm:px-6',
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
