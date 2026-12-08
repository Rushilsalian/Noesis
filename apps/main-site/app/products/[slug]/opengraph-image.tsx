import { renderOgCard, ogContentType, ogSize } from '../../_og/og-card';
import { getBrandRegistry, getFamilyBySlug, getProductBySlug } from '../../../lib/registry';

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
  const registry = getBrandRegistry();
  const product = getProductBySlug(slug, registry);
  if (!product) {
    return renderOgCard({
      eyebrow: 'Noesis',
      title: 'Clarity, built.',
      body: 'Focused software products across data, places, code and cloud.',
    });
  }
  const family = getFamilyBySlug(product.family, registry);
  return renderOgCard({
    eyebrow: `${product.name} by Noesis · ${family?.name ?? product.family}`,
    title: product.headline,
    body: product.oneLiner,
    family: product.family,
  });
}

