import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { marketingBands, marketingLight } from '@noesis/ui/tokens/marketing';
import { getLineColour } from '../../components/line-colour';

export const ogSize = { width: 1200, height: 630 };
export const ogContentType = 'image/png';

const FONT = 'Atkinson Hyperlegible Next';

async function fonts() {
  const dir = join(process.cwd(), 'app/_og/fonts/atkinson-hyperlegible-next');
  const [regular, bold] = await Promise.all([
    readFile(join(dir, 'AtkinsonHyperlegibleNext-400.ttf')),
    readFile(join(dir, 'AtkinsonHyperlegibleNext-700.ttf')),
  ]);
  return [
    { name: FONT, data: regular, weight: 400 as const, style: 'normal' as const },
    { name: FONT, data: bold, weight: 700 as const, style: 'normal' as const },
  ];
}

/** Open Graph card: a wayfinding sign in the product's line colour (signal yellow by default). */
export async function renderOgCard({
  label,
  title,
  body,
  product,
}: {
  label: string;
  title: string;
  body?: string;
  /** Product slug; picks the line colour. */
  product?: string;
}) {
  const band = product ? getLineColour(product).band : 'signal';
  const c = band === 'ink' ? marketingBands.signal : marketingBands[band];
  const ink = marketingLight.foreground;
  const paper = marketingLight.background;
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: c.background,
          color: c.foreground,
          fontFamily: FONT,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '28px 72px',
            background: ink,
            color: paper,
            fontSize: 30,
          }}
        >
          <div style={{ fontWeight: 700 }}>Noesis</div>
          <div>{label}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', padding: '0 72px' }}>
          <div
            style={{
              fontWeight: 700,
              fontSize: title.length > 60 ? 66 : 88,
              lineHeight: 1.02,
              letterSpacing: -2.5,
              maxWidth: 1040,
            }}
          >
            {title}
          </div>
          {body ? (
            <div style={{ marginTop: 26, fontSize: 30, lineHeight: 1.35, color: c['muted-foreground'], maxWidth: 960 }}>
              {body}
            </div>
          ) : null}
        </div>
        <svg width="1200" height="90" viewBox="0 0 1200 90">
          <path d="M0 40 H1200" stroke={c.foreground} strokeWidth="12" />
          {[84, 430, 776, 1122].map((x) => (
            <circle key={x} cx={x} cy="40" r="17" fill={paper} stroke={ink} strokeWidth="9" />
          ))}
        </svg>
      </div>
    ),
    { ...ogSize, fonts: await fonts() },
  );
}
