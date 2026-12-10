import { ArrowLink, PageHero, Section } from '../../components/blocks';
import { LAB_DESCRIPTION, LabList } from '../../components/lab';
import { ProductCard } from '../../components/product-card';
import { pageMetadata } from '../../components/seo';
import { getCoreProducts, getLabProducts } from '../../lib/registry';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/products',
  'Products',
  'Noesis core products: Lineage maps legacy SQL, GitQL version-controls database schemas, and Embed ships customer-facing dashboards.',
);

export default function ProductsPage() {
  const core = getCoreProducts();
  const lab = getLabProducts();

  return (
    <>
      <PageHero
        eyebrow="Products"
        title="Three tools for the databases you already run."
        lead="Map a legacy schema, put it under version control, and share its data with your customers. Each product is built to be read-only by default and clear about what it touches."
      />
      <Section id="core" eyebrow="Core products" title="Ready to use today.">
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {core.map((p) => (
            <li key={p.slug} className="flex">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </Section>
      {lab.length > 0 ? (
        <Section id="lab" tone="muted" eyebrow="Noesis Lab · in R&D" title="From the Lab." lead={LAB_DESCRIPTION}>
          <LabList products={lab} />
          <div className="mt-6">
            <ArrowLink href="/lab">About Noesis Lab</ArrowLink>
          </div>
        </Section>
      ) : null}
    </>
  );
}
