import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ThemeScript } from '@noesis/ui/layout/theme-script';
import { plexMono, plexSans } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Noesis', template: '%s | Noesis' },
  description: 'Focused software products by Noesis: Lineage, Embed, Atlas and more.',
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
