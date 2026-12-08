import { PageHero, Section } from '../../components/blocks';
import { ProductsCatalog } from '../../components/products-catalog';
import { pageMetadata } from '../../components/seo';
import { getBrandRegistry } from '../../lib/registry';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/products',
  'Products',
  'All Noesis products across Data, Geo, Developer & AI, and Cloud.',
);

export default function ProductsPage() {
  const registry = getBrandRegistry();

  return (
    <>
      <PageHero
        eyebrow="Products"
        title="Software built for clarity."
        lead="Filter by product family or availability status across our live tools and early-access studio builds."
      />
      <Section
        id="catalog"
        eyebrow="Studio catalog"
        title={`${registry.products.length} products across ${registry.families.length} families.`}
      >
        <ProductsCatalog families={registry.families} products={registry.products} />
      </Section>
    </>
  );
}

