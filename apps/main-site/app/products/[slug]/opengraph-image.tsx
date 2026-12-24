import { renderOgCard, ogContentType, ogSize } from '../../_og/og-card';
import { getBrandRegistry, getProductBySlug } from '../../../lib/registry';

export const dynamic = 'force-static';
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams(): { slug: string }[] {
  return getBrandRegistry().products.map((p) => ({ slug: p.slug }));
}

export default async function ProductOpengraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  if (!product) {
    return renderOgCard({
      label: 'Products',
      title: 'Clarity, built.',
      body: 'Focused software products across data, places, code and cloud.',
    });
  }
  return renderOgCard({
    label: `${product.name} by Noesis`,
    title: product.headline,
    body: product.oneLiner,
    product: product.slug,
  });
}

