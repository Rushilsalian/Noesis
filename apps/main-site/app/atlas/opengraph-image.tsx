import { renderOgCard, ogContentType, ogSize } from '../_og/og-card';

export const dynamic = 'force-static';
export const alt = 'Noesis Atlas: Property markets on a map.';
export const size = ogSize;
export const contentType = ogContentType;

export default async function OpengraphImage() {
  return renderOgCard({
    eyebrow: 'Noesis Atlas',
    title: 'Property markets on a map.',
    body: 'Projects, launches and price trends by micro-market. Coming soon.',
  });
}
