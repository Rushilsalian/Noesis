import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFamilyAccent } from '@noesis/ui/brand/family-accent';
import { cn } from '@noesis/ui/lib/cn';
import { ButtonLink, CtaBand, DarkBand, Container, Eyebrow, Section } from '../../../components/blocks';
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
  const accent = getFamilyAccent(family.slug);

  return (
    <>
      <DarkBand labelledBy="page-title">
        <Container className="py-16 sm:py-24">
          <div className="max-w-2xl">
            <div className="mb-6 flex items-center gap-2.5">
              <span aria-hidden="true" className={cn('size-2.5 rounded-full', accent.bgClass)} />
              <Eyebrow>Product family</Eyebrow>
            </div>
            <h1 id="page-title" className="mk-display text-h1 text-balance sm:text-display">
              {family.name}
            </h1>
            <p className="mt-6 text-lg text-pretty text-muted-foreground">{family.promise}</p>
            {family.body ? (
              <div className="mt-6">
                <MdxBody content={family.body} className="text-base text-pretty text-muted-foreground" />
              </div>
            ) : null}
          </div>
        </Container>
      </DarkBand>

      <Section
        id="family-products"
        eyebrow={`${products.length} product${products.length === 1 ? '' : 's'}`}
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

