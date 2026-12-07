import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { ProductLockup } from './product-lockup';

export const DEFAULT_STUDIO_URL = 'https://noesis-site.vercel.app';

export interface AppBrandHeaderProps {
  slug: string;
  name: string;
  family: string;
  homeHref?: string | undefined;
  studioUrl?: string | undefined;
  className?: string | undefined;
  as?: 'h1' | 'span' | undefined;
}

/** Shared product-app header lockup with an optional back-link to the studio site. */
export function AppBrandHeader({
  slug,
  name,
  family,
  homeHref = '/',
  as: Tag = 'span',
  className,
}: AppBrandHeaderProps): ReactNode {
  return (
    <Tag className={cn('inline-flex items-center gap-3', className)}>
      <a href={homeHref} className="inline-flex items-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <ProductLockup slug={slug} name={name} family={family} size="sm" />
      </a>
    </Tag>
  );
}

/** Shared consistent footer for product apps linking back to the Noesis studio site. */
export function AppBrandFooter({
  productName,
  studioUrl = DEFAULT_STUDIO_URL,
  extraLinks,
  className,
}: {
  productName: string;
  studioUrl?: string | undefined;
  extraLinks?: readonly { href: string; label: string }[] | undefined;
  className?: string | undefined;
}): ReactNode {
  const base = studioUrl.replace(/\/+$/, '');
  return (
    <footer className={cn('border-t border-border bg-card px-4 py-3 text-caption text-muted-foreground', className)}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span>{productName} by Noesis — Clarity, built.</span>
        <nav aria-label="Noesis studio links" className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {extraLinks?.map((l) => (
            <a key={l.href} href={l.href} className="transition-colors hover:text-foreground">
              {l.label}
            </a>
          ))}
          <a href={`${base}/products`} className="font-medium text-foreground transition-colors hover:text-primary">
            All Noesis products
          </a>
        </nav>
      </div>
    </footer>
  );
}
