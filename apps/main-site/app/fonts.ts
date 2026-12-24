import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next } from 'next/font/google';

// Self-hosted at build time by next/font (no runtime request to Google). The CSS variables feed
// --font-sans / --font-display / --font-mono in @noesis/ui marketing-tokens.css.
export const hyperlegible = Atkinson_Hyperlegible_Next({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-hyperlegible',
});

export const hyperlegibleMono = Atkinson_Hyperlegible_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-hyperlegible-mono',
  preload: false,
});
