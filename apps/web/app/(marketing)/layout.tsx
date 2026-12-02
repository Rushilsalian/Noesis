import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { SiteFooter } from '../../components/marketing/site-footer';
import { SiteHeader } from '../../components/marketing/site-header';

const inter = Inter({ subsets: ['latin'], weight: ['400', '600'], display: 'swap' });

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${inter.className} flex min-h-screen flex-col`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-foreground"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
