import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { STUDIO_DESCRIPTION } from '@noesis/shared';
import { THEME_STORAGE_KEY } from '@noesis/ui/lib/theme';
import { marketingDark } from '@noesis/ui/tokens/marketing';
import { AssistantMount } from '../components/assistant/mount';
import { HOME_TITLE, organizationJsonLd } from '../components/seo';
import { SiteFooter } from '../components/site-footer';
import { SiteHeader } from '../components/site-header';
import { SITE_URL } from '../lib/site-config';
import { hyperlegible, hyperlegibleMono } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: HOME_TITLE, template: '%s | Noesis' },
  description: STUDIO_DESCRIPTION,
  applicationName: 'Noesis',
};

export const viewport: Viewport = {
  themeColor: marketingDark.background,
};

/** The site is dark unless the visitor chose light. Runs before first paint. */
const THEME_INIT = `try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='light')document.documentElement.classList.replace('dark','light')}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${hyperlegible.variable} ${hyperlegibleMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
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
