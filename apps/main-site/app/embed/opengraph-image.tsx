import { renderOgCard, ogContentType, ogSize } from '../_og/og-card';

export const dynamic = 'force-static';
export const alt = 'Noesis Embed: Dashboards inside your product.';
export const size = ogSize;
export const contentType = ogContentType;

export default async function OpengraphImage() {
  return renderOgCard({
    eyebrow: 'Noesis Embed',
    title: 'Dashboards inside your product.',
    body: 'Embedded, multi-tenant dashboards with tenant isolation enforced server-side.',
  });
}
