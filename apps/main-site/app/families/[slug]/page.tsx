import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ButtonLink, Container, CtaBand, PageHero, Section } from '../../../components/blocks';
import { MdxBody } from '../../../components/mdx-content';
import { ProductCard } from '../../../components/product-card';
import { pageMetadata } from '../../../components/seo';
import { getBrandRegistry, getFamilyBySlug } from '../../../lib/registry';

export const dynamic = 'force-static';

export function generateStaticParams(): { slug: string }[] {
  return getBrandRegistry().families.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const family = getFamilyBySlug(slug);
  if (!family) return {};
  return pageMetadata(`/families/${family.slug}`, `${family.name} family`, family.promise);
}

export default async function FamilyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const registry = getBrandRegistry();
  const family = getFamilyBySlug(slug, registry);
  if (!family) notFound();

  const products = registry.products.filter((p) => p.family === family.slug);

  return (
    <>
      <PageHero title={family.name} lead={family.promise} />
      {family.body ? (
        <Container className="pt-14">
          <MdxBody content={family.body} className="max-w-3xl space-y-4 text-pretty" />
        </Container>
      ) : null}

      <Section
        id="family-products"
        title={`Products in ${family.name}.`}
      >
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <li key={p.slug} className="flex">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </Section>

      <CtaBand
        title="Explore the rest of the studio."
        lead="Every Noesis family shares one visual language, read-only defaults and honest pricing."
      >
        <ButtonLink href="/products" arrow>
          View all products
        </ButtonLink>
        <ButtonLink href="/about" variant="secondary">
          About Noesis
        </ButtonLink>
      </CtaBand>
    </>
  );
}

