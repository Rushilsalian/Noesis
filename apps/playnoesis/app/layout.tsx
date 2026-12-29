import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { THEME_STORAGE_KEY } from '@noesis/ui/lib/theme';
import { darkColors } from '@noesis/ui/tokens';
import { SiteFooter } from '../components/site-footer';
import { GameHud } from '../components/game/game-hud';
import { LEVELS } from '../lib/game/levels';
import { SITE_URL } from '../lib/site';
import { newsreader, plexMono, plexSans } from './fonts';
import './globals.css';

const DESCRIPTION =
  'An interactive game that shows what you miss without data lineage and embedded analytics, then lets you solve real incidents with Lineage and Embed by Noesis.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'PlayNoesis — play, learn & execute', template: '%s | PlayNoesis' },
  description: DESCRIPTION,
  applicationName: 'PlayNoesis',
  openGraph: { title: 'PlayNoesis — play, learn & execute', description: DESCRIPTION, url: SITE_URL, siteName: 'PlayNoesis' },
};

export const viewport: Viewport = {
  themeColor: darkColors.background,
};

/** The game is dark unless the player chose light. Runs before first paint. */
const THEME_INIT = `try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='light')document.documentElement.classList.replace('dark','light')}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`dark ${plexSans.variable} ${plexMono.variable} ${newsreader.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className="pn-stage flex min-h-screen flex-col text-foreground antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <GameHud levels={LEVELS} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
