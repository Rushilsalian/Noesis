import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ThemeScript } from '@noesis/ui/layout/theme-script';
import { plexMono, plexSans } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  title: 'Noesis Atlas',
  description: 'Real-estate market maps and trends.',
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
