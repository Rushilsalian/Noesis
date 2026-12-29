import { notFound } from 'next/navigation';
import { getBrandRegistry, getGuideBySlug } from '../../../lib/registry';
import { renderOgCard, ogContentType, ogSize } from '../../_og/og-card';

export const dynamic = 'force-static';
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams(): { slug: string }[] {
  return getBrandRegistry().guides.map((g) => ({ slug: g.slug }));
}

export default async function GuideOpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const guide = getGuideBySlug((await params).slug);
  if (!guide) notFound();
  return renderOgCard({ label: 'Guide', title: guide.title, product: guide.product });
}
