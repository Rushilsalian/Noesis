import type { ReactNode } from 'react';
import Link from 'next/link';
import { DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';

/** Viewer and Compare links; `current` marks the active page for assistive tech. */
export function LineageNav({ current }: { current?: 'viewer' | 'compare' }) {
  const link =
    'rounded-sm text-caption text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:font-medium aria-[current=page]:text-foreground';
  return (
    <nav aria-label="Lineage tools" className="flex items-center gap-3">
      <Link href="/" className={link} {...(current === 'viewer' ? { 'aria-current': 'page' as const } : {})}>
        Viewer
      </Link>
      <Link href="/compare" className={link} {...(current === 'compare' ? { 'aria-current': 'page' as const } : {})}>
        Compare
      </Link>
      <Link href="/pricing" className={link}>
        Pricing
      </Link>
      <Link href="/w" className={link}>
        Workspaces
      </Link>
    </nav>
  );
}

/**
 * Page header shared by every /lineage view: a single h1 ("Lineage by Noesis" plus the file or report name),
 * optional status text and actions, and the theme toggle.
 */
export function LineageHeader({
  name,
  note,
  actions,
  current,
}: {
  /** File or report name, shown after "Lineage". */
  name?: string;
  note?: ReactNode;
  actions?: ReactNode;
  current?: 'viewer' | 'compare';
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-card px-4 py-2">
      <h1 className="flex min-w-0 items-baseline gap-2 text-h3 text-foreground">
        <ProductLockup slug="lineage" name="Lineage" family="data" size="sm" />
        {name ? (
          <span className="truncate font-mono text-small font-normal text-muted-foreground" title={name}>
            {name}
          </span>
        ) : null}
      </h1>
      {note ? <p className="text-small text-muted-foreground">{note}</p> : null}
      <div className="ml-auto flex items-center gap-3">
        {actions}
        <LineageNav {...(current !== undefined ? { current } : {})} />
        <a
          href={`${DEFAULT_STUDIO_URL}/products`}
          className="hidden text-caption text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
        >
          All Noesis products
        </a>
        <ThemeToggle />
      </div>
    </header>
  );
}
