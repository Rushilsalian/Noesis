import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { darkColors, type ColorToken } from '@noesis/ui/tokens';

export const ogSize = { width: 1200, height: 630 };
export const ogContentType = 'image/png';

const c = darkColors;

const FAMILY_ACCENT_TOKEN: Readonly<Record<string, ColorToken>> = {
  data: 'family-data',
  geo: 'family-geo',
  'developer-ai': 'family-developer-ai',
  cloud: 'family-cloud',
};

async function fonts() {
  const dir = join(process.cwd(), 'app/_og/fonts');
  const [plex, newsreader] = await Promise.all([
    readFile(join(dir, 'ibm-plex-sans/IBMPlexSans-SemiBold.ttf')),
    readFile(join(dir, 'newsreader/Newsreader72pt-Medium.ttf')),
  ]);
  return [
    { name: 'IBM Plex Sans', data: plex, weight: 600 as const, style: 'normal' as const },
    { name: 'Newsreader', data: newsreader, weight: 500 as const, style: 'normal' as const },
  ];
}

/**
 * Open Graph card: dark band, blueprint grid, Newsreader headline, family accent bar.
 */
export async function renderOgCard({
  eyebrow,
  title,
  body,
  family,
}: {
  eyebrow: string;
  title: string;
  body: string;
  family?: string;
}) {
  const accentKey = family ? FAMILY_ACCENT_TOKEN[family] : undefined;
  const accentColor = accentKey ? c[accentKey] : c.primary;
  const grid = `linear-gradient(to right, ${c.border} 1px, transparent 1px), linear-gradient(to bottom, ${c.border} 1px, transparent 1px)`;
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: c.background,
          backgroundImage: grid,
          backgroundSize: '40px 40px',
          color: c.foreground,
          fontFamily: 'IBM Plex Sans',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <svg width="48" height="48" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="7" fill={c.primary} />
            <path
              d="M10 22V10l12 12V10"
              fill="none"
              stroke={c['primary-foreground']}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="10" cy="22" r="2.75" fill={c['primary-foreground']} />
            <circle cx="22" cy="10" r="2.75" fill={c['primary-foreground']} />
          </svg>
          <div style={{ fontSize: 32 }}>Noesis</div>
          <div
            style={{
              marginLeft: 16,
              padding: '6px 14px',
              border: `1px solid ${c.border}`,
              borderRadius: 999,
              background: c.card,
              color: c['muted-foreground'],
              fontSize: 20,
              letterSpacing: 2,
              textTransform: 'uppercase',
            }}
          >
            {eyebrow}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontFamily: 'Newsreader', fontSize: 80, lineHeight: 1.06, letterSpacing: -1.5, maxWidth: 1000 }}>
            {title}
          </div>
          <div style={{ marginTop: 26, fontSize: 28, lineHeight: 1.4, color: c['muted-foreground'], maxWidth: 940 }}>
            {body}
          </div>
        </div>
        <div style={{ display: 'flex', height: 4, width: 160, background: accentColor, borderRadius: 2 }} />
      </div>
    ),
    { ...ogSize, fonts: await fonts() },
  );
}
