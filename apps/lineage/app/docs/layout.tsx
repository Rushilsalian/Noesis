import type { ReactNode } from 'react';
import { AppBrandFooter, DEFAULT_STUDIO_URL } from '@noesis/ui/brand/app-brand';
import { ThemeToggle } from '@noesis/ui/layout/theme-toggle';
import { Brand } from '../../components/brand';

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
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Brand />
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
      <main id="main" className="mx-auto min-w-0 max-w-4xl px-4 py-8 pb-16 sm:px-6">
        {children}
      </main>
      <AppBrandFooter productName="Lineage" />
    </div>
  );
}
