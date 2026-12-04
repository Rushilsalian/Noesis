import { JetBrains_Mono, Newsreader, Public_Sans } from 'next/font/google';

// Newsreader, Public Sans, JetBrains Mono: SIL Open Font License 1.1.
const display = Newsreader({ subsets: ['latin'], axes: ['opsz'], variable: '--dp-font-display', display: 'swap' });
const sans = Public_Sans({ subsets: ['latin'], variable: '--dp-font-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--dp-font-mono', display: 'swap' });

export const fonts = {
  className: `${display.variable} ${sans.variable} ${mono.variable}`,
  display: 'var(--dp-font-display)',
  chartFamily: sans.style.fontFamily,
  credits: [
    { family: 'Newsreader', role: 'Display serif (headlines, panel titles)', licence: 'SIL OFL 1.1' },
    { family: 'Public Sans', role: 'UI and body', licence: 'SIL OFL 1.1' },
    { family: 'JetBrains Mono', role: 'Code, SQL', licence: 'SIL OFL 1.1' },
  ],
};
