import { Archivo, Martian_Mono } from 'next/font/google';

// Self-hosted at build time by next/font (no runtime request to Google). The CSS variables feed
// --font-sans / --font-display / --font-mono in @noesis/ui marketing-tokens.css. The width axis is
// what separates headings (expanded) from text, and condenses code.
export const archivo = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  display: 'swap',
  variable: '--font-archivo',
});

export const martianMono = Martian_Mono({
  subsets: ['latin'],
  axes: ['wdth'],
  display: 'swap',
  variable: '--font-martian-mono',
  preload: false,
});
