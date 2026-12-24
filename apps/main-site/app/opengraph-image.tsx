import { STUDIO_DESCRIPTION, STUDIO_TAGLINE } from '@noesis/shared';
import { renderOgCard, ogContentType, ogSize } from './_og/og-card';

export const dynamic = 'force-static';
export const alt = `Noesis — ${STUDIO_TAGLINE}`;
export const size = ogSize;
export const contentType = ogContentType;

export default async function OpengraphImage() {
  return renderOgCard({
    label: STUDIO_TAGLINE,
    title: 'See what breaks before you change it.',
    body: STUDIO_DESCRIPTION,
  });
}
