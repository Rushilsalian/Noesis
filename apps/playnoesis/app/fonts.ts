import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from 'next/font/google';

// Self-hosted at build time by next/font (no runtime request to Google). The CSS variables feed
// --font-sans / --font-mono / --font-display in @noesis/ui tokens.css.
export const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-plex-sans',
});

export const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-plex-mono',
  preload: false,
});

/**
 * Display headlines only (marketing layer). One static weight (500, upright): every display use is
 * weight 500 and no italic is used, so the variable opsz/wght file (about 129 KB) is not needed.
 */
export const newsreader = Newsreader({
  subsets: ['latin'],
  weight: '500',
  style: 'normal',
  display: 'swap',
  variable: '--font-newsreader',
});
