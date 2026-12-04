import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';

// IBM Plex Sans + IBM Plex Mono: SIL Open Font License 1.1.
const sans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--dp-font-sans', display: 'swap' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--dp-font-mono', display: 'swap' });

export const fonts = {
  className: `${sans.variable} ${mono.variable}`,
  /** Display uses the sans family at a heavier weight. */
  display: 'var(--dp-font-sans)',
  chartFamily: sans.style.fontFamily,
  credits: [
    { family: 'IBM Plex Sans', role: 'Display + UI', licence: 'SIL OFL 1.1' },
    { family: 'IBM Plex Mono', role: 'Code, SQL, tabular figures', licence: 'SIL OFL 1.1' },
  ],
};
