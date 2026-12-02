import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SITE_URL } from '../lib/marketing/site-config';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Noesis', template: '%s | Noesis' },
  description: 'Data visualisation products: Lineage, Embed and Atlas.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
