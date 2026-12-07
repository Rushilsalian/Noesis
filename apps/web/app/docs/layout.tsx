import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppBrandFooter, DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { NoesisWordmark } from '@noesis/ui/brand/noesis-mark';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { DocsNav, DocsPager } from '../../components/docs/docs-nav';
import { OnThisPage } from '../../components/docs/on-this-page';

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:border focus:bg-card focus:px-3 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="inline-flex min-h-8 items-center rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
              <NoesisWordmark className="text-sm" markClassName="size-5" />
            </Link>
            <span aria-hidden className="text-muted-foreground">/</span>
            <span className="text-sm text-muted-foreground">Documentation</span>
          </div>
          <div className="flex items-center gap-3">
            <a href={`${DEFAULT_STUDIO_URL}/products`} className="hidden text-caption text-muted-foreground hover:text-foreground sm:inline-flex">
              All Noesis products
            </a>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-x-10 gap-y-6 px-4 py-8 sm:px-6 grid-cols-[minmax(0,1fr)] md:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_14rem]">
        <div className="md:sticky md:top-20 md:self-start">
          <DocsNav />
        </div>
        <main id="main" className="min-w-0 pb-16">
          <div>
            {children}
            <DocsPager />
          </div>
        </main>
        <div className="hidden xl:sticky xl:top-20 xl:block xl:self-start">
          <OnThisPage />
        </div>
      </div>
      <AppBrandFooter productName="Noesis Docs" />
    </div>
  );
}
