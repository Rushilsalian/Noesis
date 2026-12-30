'use client';

import { usePathname } from 'next/navigation';
import { EMBED_PRODUCT_URL, GITHUB_URL, LINEAGE_PRODUCT_URL, STUDIO_URL } from '../lib/site';

/** Hidden inside a level, so the game keeps the whole screen. */
export function SiteFooter() {
  if (usePathname().split('/').length > 2) return null;
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-small text-muted-foreground sm:flex-row sm:items-center sm:px-6">
        <p>
          PlayNoesis is a game by{' '}
          <a href={STUDIO_URL} className="text-foreground underline underline-offset-4">
            Noesis
          </a>
          . Every company and record in it is fictional. Progress stays in your browser.
        </p>
        <nav aria-label="Products" className="flex flex-wrap gap-2 sm:ml-auto sm:gap-4">
          <a href={LINEAGE_PRODUCT_URL} className="inline-flex min-h-[44px] items-center px-1 hover:text-foreground">Lineage</a>
          <a href={EMBED_PRODUCT_URL} className="inline-flex min-h-[44px] items-center px-1 hover:text-foreground">Embed</a>
          <a href={GITHUB_URL} className="inline-flex min-h-[44px] items-center px-1 hover:text-foreground">GitHub</a>
        </nav>
      </div>
    </footer>
  );
}
