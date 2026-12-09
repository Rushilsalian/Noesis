import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ThemeScript } from '@noesis/ui/layout/theme-script';
import { WEB_ORIGIN } from '../lib/site';
import { plexMono, plexSans } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(WEB_ORIGIN),
  applicationName: 'Noesis',
  title: { default: 'Noesis', template: '%s | Noesis' },
  description: 'Focused software products by Noesis: Lineage, Embed, Atlas and more.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${plexSans.variable} ${plexMono.variable}`} suppressHydrationWarning>
      <head>
        <ThemeScript />
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-WF2382RH" />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date());`,
          }}
        />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
