import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLabProduct, isWaitlistStatus, type ProductCta, type ProductStatus } from '@noesis/shared';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { cn } from '@noesis/ui/lib/cn';
import {
  ArrowLink,
  Band,
  Bullets,
  ButtonLink,
  CodeBlock,
  Container,
  CtaBand,
  FeatureGrid,
  Section,
  Steps,
} from '../../../components/blocks';
import { AtlasIllustration } from '../../../components/illustrations';
import { getLineColour } from '../../../components/line-colour';
import { ColumnTrace, LineageViewerShot } from '../../../components/visuals/lineage-viewer';
import { RouteMap } from '../../../components/visuals/route-map';
import { SchemaTimeline } from '../../../components/visuals/schema-timeline';
import { TenantDemo } from '../../../components/visuals/tenant-demo';
import { GuideList } from '../../../components/guide-list';
import { LabNotice } from '../../../components/lab';
import { MdxBody } from '../../../components/mdx-content';
import { anchorSlug } from '../../../content/assistant/anchors';
import { gitqlQuickstartSnippet, lineageGuide } from '../../../content/snippets';
import { PlayProductSection } from '../../../components/play-noesis';
import { ProductCard } from '../../../components/product-card';
import { breadcrumbJsonLd, faqJsonLd, pageMetadata, softwareApplicationJsonLd } from '../../../components/seo';
import { WaitlistForm } from '../../../components/waitlist-form';
import {
  getBrandRegistry,
  getFamilyBySlug,
  getGuidesForProduct,
  getProductBySlug,
  getRelatedProducts,
} from '../../../lib/registry';
import { absoluteUrl, resolveProductHref } from '../../../lib/site-config';

export const dynamic = 'force-static';

export function generateStaticParams(): { slug: string }[] {
  return getBrandRegistry().products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  if (!product) return {};
  return pageMetadata(
    `/products/${product.slug}`,
    product.seoTitle ?? `${product.name} by Noesis`,
    product.seoDescription ?? product.oneLiner,
    `/products/${product.slug}/opengraph-image`,
  );
}

function renderCta(cta: ProductCta, variant: 'primary' | 'secondary' = 'primary') {
  if ('waitlist' in cta) {
    return (
      <ButtonLink href="#waitlist" variant={variant} arrow>
        {cta.label}
      </ButtonLink>
    );
  }
  return (
    <ButtonLink href={resolveProductHref(cta.href)} variant={variant} external={Boolean(cta.external)} arrow>
      {cta.label}
    </ButtonLink>
  );
}

/** Waitlist copy per status: beta invites, early access, or R&D updates for Lab projects. */
function waitlistCopy(name: string, status: ProductStatus): { title: string; lead: string } {
  if (status === 'research') {
    return {
      title: `Follow ${name} R&D.`,
      lead: 'We will email you when it moves out of the Lab. Nothing else.',
    };
  }
  if (status === 'beta') {
    return {
      title: `Join the ${name} beta.`,
      lead: 'We onboard beta users in small groups and help you get set up.',
    };
  }
  return {
    title: `Join the ${name} waitlist.`,
    lead: 'Free during early access while we onboard design partners.',
  };
}

function productVisual(slug: string) {
  if (slug === 'lineage') {
    return <RouteMap />;
  }
  if (slug === 'embed') return <TenantDemo />;
  if (slug === 'atlas') return <AtlasIllustration />;
  if (slug === 'gitql') return <SchemaTimeline />;
  return null;
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const registry = getBrandRegistry();
  const product = getProductBySlug(slug, registry);
  if (!product) notFound();

  const family = getFamilyBySlug(product.family, registry);
  const related = getRelatedProducts(product, registry);
  const guides = getGuidesForProduct(product.slug, registry).slice(0, 6);
  const line = getLineColour(product.slug);
  const visual = productVisual(product.slug);
  const acceptsWaitlist = isWaitlistStatus(product.status);
  const inLab = isLabProduct(product);
  const waitlist = waitlistCopy(product.name, product.status);
  const pageUrl = absoluteUrl(`/products/${product.slug}`);
  const breadcrumbs = breadcrumbJsonLd([
    { name: 'Home', url: absoluteUrl('/') },
    inLab
      ? { name: 'Noesis Lab', url: absoluteUrl('/lab') }
      : { name: 'Products', url: absoluteUrl('/products') },
    { name: product.name, url: pageUrl },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(softwareApplicationJsonLd(product, pageUrl)),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbs),
        }}
      />

      {product.faq && product.faq.length > 0 ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(product.faq, pageUrl)) }}
        />
      ) : null}

      <Band labelledBy="page-title" tone={line.band}>
        <Container
          className={cn(
            'py-12 sm:py-16',
            product.slug === 'embed' || product.slug === 'gitql' || product.slug === 'atlas'
              ? 'grid items-center gap-12 lg:grid-cols-2 lg:gap-16'
              : null,
          )}
        >
          <div className="min-w-0">
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
              <ProductLockup slug={product.slug} name={product.name} family={product.family} />
              <StatusBadge status={product.status} />
              {product.relationshipNote ? <span className="text-small">{product.relationshipNote}</span> : null}
            </div>
            <h1
              id="page-title"
              className="mk-display max-w-4xl"
            >
              {product.headline}
            </h1>
            <p className="mt-5 max-w-2xl text-pretty text-muted-foreground">{product.oneLiner}</p>

            <div className="mt-8 flex flex-wrap gap-3">
              {renderCta(product.cta, 'primary')}
              {product.secondaryCta ? renderCta(product.secondaryCta, 'secondary') : null}
              {product.githubUrl && !product.secondaryCta ? (
                <ButtonLink href={product.githubUrl} variant="secondary" external arrow>
                  View on GitHub
                </ButtonLink>
              ) : null}
            </div>
            {family ? (
              <p className="mt-6 text-small text-muted-foreground">
                Part of the{' '}
                <Link href={`/families/${family.slug}`} className="text-foreground underline underline-offset-4">
                  {family.name}
                </Link>{' '}
                family.
              </p>
            ) : null}
            {product.lab ? <LabNotice name={product.name} lab={product.lab} className="mt-8 max-w-2xl" /> : null}
          </div>
          {visual ? <div className={cn('min-w-0', product.slug === 'lineage' && 'mt-10')}>{visual}</div> : null}
        </Container>
      </Band>

      <Section id="problem" title="Why we built this." lead={product.problem}>
        {product.body ? (
          <div className="max-w-3xl">
            <MdxBody content={product.body} />
          </div>
        ) : null}
      </Section>

      {product.slug === 'lineage' ? (
        <Section
          id="viewer"
          title="Open any procedure and read what it does."
          lead="Reads, writes, callers and the business rules inside, next to the graph. Below, the same scan at column level."
        >
          <LineageViewerShot />
          <div className="mt-8">
            <ColumnTrace />
          </div>
        </Section>
      ) : null}

      <Section id="how-it-works" tone="muted" title="Three clear steps.">
        <Steps steps={product.steps} lineClass={line.bg} />
      </Section>

      {product.slug === 'lineage' || product.slug === 'embed' ? <PlayProductSection mode={product.slug} /> : null}

      {product.slug === 'gitql' ? (
        <Section id="quickstart" title="Eight commands to a versioned schema.">
          <CodeBlock label="Put a PostgreSQL schema under version control" code={gitqlQuickstartSnippet} />
        </Section>
      ) : null}

      {product.slug === 'lineage' ? (
        <Section
          id="get-started"
          title="Every command you need."
          lead="Copy, replace the server, database and login with yours, and run. Everything except share stays on your machine."
        >
          <ol className="grid">
            {lineageGuide.map((step) => (
              <li key={step.id} id={`get-started-${step.id}`} className="grid min-w-0 gap-x-10 gap-y-4 border-t border-border py-7 lg:grid-cols-[20rem_minmax(0,1fr)]">
                <div>
                  <h3 className="text-h3">{step.title}</h3>
                  <p className="mt-1.5 text-small text-pretty text-muted-foreground">{step.body}</p>
                </div>
                <CodeBlock label={step.label} code={step.code} />
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      <Section id="features" title={`What ${product.name} does.`}>
        <FeatureGrid features={product.features} />
      </Section>

      <Section
        id="audience-trust"
        tone="muted"
        title={inLab ? 'Who it is for, and how it will earn trust.' : 'Who it is for, and how it earns trust.'}
      >
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <div className="space-y-4">
            <h3 className="text-h3">Built for</h3>
            <p className="text-lg text-pretty text-foreground">{product.audience}</p>
            {product.openSource ? (
              <p className="text-sm text-muted-foreground">
                Part of our open-source commitment.{' '}
                <ArrowLink href="/open-source" className="ml-1">
                  See open-source tools
                </ArrowLink>
              </p>
            ) : null}
          </div>
          {product.trustPoints.length > 0 ? (
            <div className="space-y-4">
              <h3 className="text-h3">{inLab ? 'Design commitments' : 'Trust guarantees'}</h3>
              <Bullets items={product.trustPoints} />
            </div>
          ) : null}
        </div>
      </Section>

      {product.faq && product.faq.length > 0 ? (
        <Section id="faq" title="Common questions.">
          <dl className="grid gap-x-16 gap-y-8 md:grid-cols-2">
            {product.faq.map((item) => (
              <div key={item.q} id={`faq-${anchorSlug(item.q)}`} className="border-t border-border pt-5">
                <dt className="text-base font-semibold text-foreground">{item.q}</dt>
                <dd className="mt-2 text-pretty text-muted-foreground">{item.a}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : null}

      {guides.length > 0 ? (
        <Section id="guides" title={`Go deeper with ${product.name}.`}>
          <GuideList guides={guides} />
          <p className="mt-8">
            <ArrowLink href="/guides">All guides</ArrowLink>
          </p>
        </Section>
      ) : null}

      {related.length > 0 ? (
        <Section
          id="related"
          tone={product.faq && product.faq.length > 0 ? 'muted' : 'default'}
          title="Works alongside"
        >
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((rel) => (
              <li key={rel.slug} className="flex">
                <ProductCard product={rel} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {acceptsWaitlist ? (
        <Section
          id="waitlist"
          tone={related.length > 0 && !(product.faq && product.faq.length > 0) ? 'muted' : 'default'}
          title={waitlist.title}
          lead={waitlist.lead}
        >
          <div className="max-w-2xl">
            <WaitlistForm productSlug={product.slug} productName={product.name} status={product.status} />
          </div>
        </Section>
      ) : (
        <CtaBand tone={line.band} title={`Get started with ${product.name} by Noesis.`} lead={product.oneLiner}>
          {renderCta(product.cta, 'primary')}
          {product.secondaryCta ? renderCta(product.secondaryCta, 'secondary') : null}
        </CtaBand>
      )}
    </>
  );
}

