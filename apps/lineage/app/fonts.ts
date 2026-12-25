import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';

// Self-hosted at build time by next/font (no runtime request to Google). The CSS variables feed
// --font-sans / --font-mono in @noesis/ui tokens.css.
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
