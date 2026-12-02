import { ImageResponse } from 'next/og';
import { mission } from '../../content/marketing';

export const dynamic = 'force-static';
export const alt = 'Noesis: clear, explorable visuals from complex data';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: 80,
          background: '#0b0f19',
          color: '#f3f4f6',
        }}
      >
        <div style={{ fontSize: 96, fontWeight: 700, color: '#818cf8' }}>Noesis</div>
        <div style={{ fontSize: 52, marginTop: 24 }}>{mission.headline}</div>
      </div>
    ),
    size,
  );
}
