import type { Metadata, Viewport } from 'next';
import { darkColors, lightColors } from '@noesis/ui/tokens';
import type { ReactNode } from 'react';
import { ThemeScript } from '@noesis/ui/layout/theme-script';
import { SiteFooter } from '../components/site-footer';
import { SiteHeader } from '../components/site-header';
import { SITE_URL } from '../lib/site-config';
import { newsreader, plexMono, plexSans } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Noesis: see your data clearly', template: '%s | Noesis' },
  description: 'Data visualisation products: Noesis Lineage, Noesis Embed, Noesis Atlas and GitQL.',
  applicationName: 'Noesis',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: lightColors.background },
    { media: '(prefers-color-scheme: dark)', color: darkColors.background },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable} ${newsreader.variable}`}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-screen flex-col antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
