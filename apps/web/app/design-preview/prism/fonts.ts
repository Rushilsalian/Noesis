import { Geist, Geist_Mono } from 'next/font/google';

// Geist + Geist Mono: SIL Open Font License 1.1.
const sans = Geist({ subsets: ['latin'], variable: '--dp-font-sans', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--dp-font-mono', display: 'swap' });

export const fonts = {
  className: `${sans.variable} ${mono.variable}`,
  display: 'var(--dp-font-sans)',
  chartFamily: sans.style.fontFamily,
  credits: [
    { family: 'Geist', role: 'Display + UI', licence: 'SIL OFL 1.1' },
    { family: 'Geist Mono', role: 'Code, SQL, figures', licence: 'SIL OFL 1.1' },
  ],
};
