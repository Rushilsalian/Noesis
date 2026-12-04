import { renderOgCard, ogContentType, ogSize } from '../_og/og-card';

export const dynamic = 'force-static';
export const alt = 'Noesis Lineage: Understand your legacy database.';
export const size = ogSize;
export const contentType = ogContentType;

export default async function OpengraphImage() {
  return renderOgCard({
    eyebrow: 'Noesis Lineage',
    title: 'Understand your legacy database.',
    body: 'Map SQL Server tables and stored procedures. Free and open source.',
  });
}
