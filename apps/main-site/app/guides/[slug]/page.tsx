import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ButtonLink, Container, CtaBand, PageHero, Section } from '../../../components/blocks';
import { GuideList } from '../../../components/guide-list';
import { getLineColour } from '../../../components/line-colour';
import { MdxBody } from '../../../components/mdx-content';
import { articleJsonLd, breadcrumbJsonLd, guideMetadata } from '../../../components/seo';
import { readingMinutes } from '../../../lib/markdown';
import { getBrandRegistry, getGuideBySlug, getProductBySlug, getRelatedGuides } from '../../../lib/registry';
import { absoluteUrl, resolveProductHref } from '../../../lib/site-config';

export const dynamic = 'force-static';
export const dynamicParams = false;

interface GuideParams {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): { slug: string }[] {
  return getBrandRegistry().guides.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: GuideParams): Promise<Metadata> {
  const guide = getGuideBySlug((await params).slug);
  return guide ? guideMetadata(guide) : {};
}

export default async function GuidePage({ params }: GuideParams) {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  const product = guide && getProductBySlug(guide.product);
  if (!guide || !product) notFound();

  const pageUrl = absoluteUrl(`/guides/${guide.slug}`);
  const related = getRelatedGuides(guide);
  const jsonLd = [
    articleJsonLd(guide, pageUrl),
    breadcrumbJsonLd([
      { name: 'Home', url: absoluteUrl('/') },
      { name: 'Guides', url: absoluteUrl('/guides') },
      { name: guide.title, url: pageUrl },
    ]),
  ];
  const updated = guide.updated ?? guide.date;

  return (
    <>
      {jsonLd.map((node, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }} />
      ))}
      <PageHero tone={getLineColour(product.slug).band} title={guide.title} lead={guide.description} />
      <article className="py-16 sm:py-20">
        <Container narrow>
          <p className="mb-10 text-small text-muted-foreground">
            By{' '}
            <Link href="/about" className="underline underline-offset-4 hover:text-foreground">
              Noesis
            </Link>{' '}
            · Updated <time dateTime={updated}>{updated}</time> · {readingMinutes(guide.body)} min read
          </p>
          <MdxBody content={guide.body} headingIds />
        </Container>
      </article>
      {related.length > 0 ? (
        <Section id="related" tone="muted" title="Read next">
          <GuideList guides={related} />
        </Section>
      ) : null}
      <CtaBand tone={getLineColour(product.slug).band} title={product.headline} lead={product.seoDescription ?? product.oneLiner}>
        <ButtonLink href={`/products/${product.slug}`} arrow>
          See {product.name} by Noesis
        </ButtonLink>
        {'href' in product.cta ? (
          <ButtonLink href={resolveProductHref(product.cta.href)} variant="secondary">
            {product.cta.label}
          </ButtonLink>
        ) : null}
      </CtaBand>
    </>
  );
}
