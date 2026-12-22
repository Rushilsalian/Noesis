import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { STUDIO_DESCRIPTION, STUDIO_TAGLINE } from '@noesis/shared';
import { ThemeScript } from '@noesis/ui/layout/theme-script';
import { darkColors, lightColors } from '@noesis/ui/tokens';
import { AssistantMount } from '../components/assistant/mount';
import { organizationJsonLd } from '../components/seo';
import { SiteFooter } from '../components/site-footer';
import { SiteHeader } from '../components/site-header';
import { SITE_URL } from '../lib/site-config';
import { newsreader, plexMono, plexSans } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `Noesis — ${STUDIO_TAGLINE}`, template: '%s | Noesis' },
  description: STUDIO_DESCRIPTION,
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
        {/* GTM fires Page View triggers on this event, so it must be queued before the container loads. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || []; dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});`,
          }}
        />
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-KCJXQ4BX" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
        />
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
        <AssistantMount />
      </body>
    </html>
  );
}
