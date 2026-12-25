import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ThemeScript } from '@noesis/ui/layout/theme-script';
import { LINEAGE_ORIGIN } from '../lib/site';
import { plexMono, plexSans } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(LINEAGE_ORIGIN),
  applicationName: 'Lineage by Noesis',
  title: { default: 'Lineage by Noesis', template: '%s | Lineage by Noesis' },
  description: 'See what depends on what in your database. Open a lineage file locally, or share a report.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${plexSans.variable} ${plexMono.variable}`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
