import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLabProduct, isWaitlistStatus, type ProductCta, type ProductStatus } from '@noesis/shared';
import { getFamilyAccent } from '@noesis/ui/brand/family-accent';
import { ProductLockup } from '@noesis/ui/brand/product-lockup';
import { StatusBadge } from '@noesis/ui/brand/status-badge';
import { cn } from '@noesis/ui/lib/cn';
import {
  ArrowLink,
  Bullets,
  ButtonLink,
  CodeBlock,
  Container,
  CtaBand,
  DarkBand,
  Eyebrow,
  FeatureGrid,
  Section,
  Steps,
} from '../../../components/blocks';
import { AtlasIllustration, EmbedIllustration, LineageIllustration } from '../../../components/illustrations';
import { GuideList } from '../../../components/guide-list';
import { LabNotice } from '../../../components/lab';
import { MdxBody } from '../../../components/mdx-content';
import { anchorSlug } from '../../../content/assistant/anchors';
import { gitqlQuickstartSnippet, lineageGuide } from '../../../content/snippets';
import { ProductCard } from '../../../components/product-card';
import { breadcrumbJsonLd, pageMetadata, softwareApplicationJsonLd } from '../../../components/seo';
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
function waitlistCopy(name: string, status: ProductStatus): { eyebrow: string; title: string; lead: string } {
  if (status === 'research') {
    return {
      eyebrow: 'Noesis Lab',
      title: `Follow ${name} R&D.`,
      lead: 'We will email you when it moves out of the Lab. Nothing else.',
    };
  }
  if (status === 'beta') {
    return {
      eyebrow: 'Beta',
      title: `Join the ${name} beta.`,
      lead: 'We onboard beta users in small groups and help you get set up.',
    };
  }
  return {
    eyebrow: 'Early access',
    title: `Join the ${name} waitlist.`,
    lead: 'Free during early access while we onboard design partners.',
  };
}

function productVisual(slug: string) {
  if (slug === 'lineage') return <LineageIllustration idPrefix="product-lineage" />;
  if (slug === 'embed') return <EmbedIllustration />;
  if (slug === 'atlas') return <AtlasIllustration />;
  if (slug === 'gitql') {
    return (
      <div id="quickstart">
        <CodeBlock label="Put a PostgreSQL schema under version control" code={gitqlQuickstartSnippet} />
      </div>
    );
  }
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
  const accent = getFamilyAccent(product.family);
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

      <DarkBand labelledBy="page-title">
        <Container
          className={cn('py-16 sm:py-24', visual && 'grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16')}
        >
          <div className="max-w-2xl">
            <div className="mb-6 flex flex-wrap items-center gap-3">
              {family ? (
                <Link
                  href={`/families/${family.slug}`}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 font-mono text-caption font-medium uppercase tracking-[0.12em] text-muted-foreground hover:text-foreground"
                >
                  <span aria-hidden="true" className={cn('size-2 rounded-full', accent.bgClass)} />
                  {family.name}
                </Link>
              ) : null}
              <StatusBadge status={product.status} />
              {product.relationshipNote ? (
                <span className={cn('font-mono text-caption font-medium', accent.textClass)}>
                  {product.relationshipNote}
                </span>
              ) : null}
            </div>

            <ProductLockup slug={product.slug} name={product.name} family={product.family} className="mb-5" />

            <h1 id="page-title" className="mk-display text-h1 text-balance sm:text-display">
              {product.headline}
            </h1>
            <p className="mt-6 text-lg text-pretty text-muted-foreground">{product.oneLiner}</p>

            <div className="mt-9 flex flex-wrap gap-3">
              {renderCta(product.cta, 'primary')}
              {product.secondaryCta ? renderCta(product.secondaryCta, 'secondary') : null}
              {product.githubUrl && !product.secondaryCta ? (
                <ButtonLink href={product.githubUrl} variant="secondary" external arrow>
                  View on GitHub
                </ButtonLink>
              ) : null}
            </div>
            {product.lab ? <LabNotice name={product.name} lab={product.lab} className="mt-8" /> : null}
          </div>
          {visual ? <div className="min-w-0">{visual}</div> : null}
        </Container>
      </DarkBand>

      <Section id="problem" eyebrow="The problem" title="Why we built this." lead={product.problem}>
        {product.body ? (
          <div className="max-w-3xl rounded-xl border border-border bg-card p-6 sm:p-8">
            <MdxBody content={product.body} />
          </div>
        ) : null}
      </Section>

      <Section id="how-it-works" tone="muted" eyebrow="How it works" title="Three clear steps.">
        <Steps steps={product.steps} />
      </Section>

      {product.slug === 'lineage' ? (
        <Section
          id="get-started"
          eyebrow="Get started"
          title="Every command you need."
          lead="Copy, replace the server, database and login with yours, and run. Everything except share stays on your machine."
        >
          <ol className="flex flex-col gap-14">
            {lineageGuide.map((step) => (
              <li key={step.id} id={`get-started-${step.id}`} className="flex min-w-0 flex-col gap-3">
                <h3 className="text-h3 font-semibold text-foreground">{step.title}</h3>
                <p className="max-w-3xl text-pretty text-muted-foreground">{step.body}</p>
                <CodeBlock label={step.label} code={step.code} />
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      <Section id="features" eyebrow="Capabilities" title={`What ${product.name} does.`}>
        <FeatureGrid features={product.features} columns={product.features.length === 4 ? 4 : 3} />
      </Section>

      <Section
        id="audience-trust"
        tone="muted"
        eyebrow="Audience & trust"
        title={inLab ? 'Who it is for, and how it will earn trust.' : 'Who it is for, and how it earns trust.'}
      >
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
          <div className="space-y-4">
            <Eyebrow>Built for</Eyebrow>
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
              <Eyebrow>{inLab ? 'Design commitments' : 'Trust guarantees'}</Eyebrow>
              <Bullets items={product.trustPoints} />
            </div>
          ) : null}
        </div>
      </Section>

      {product.faq && product.faq.length > 0 ? (
        <Section id="faq" eyebrow="FAQ" title="Common questions.">
          <dl className="grid gap-6 md:grid-cols-2">
            {product.faq.map((item) => (
              <div key={item.q} id={`faq-${anchorSlug(item.q)}`} className="rounded-xl border border-border bg-card p-6">
                <dt className="text-base font-semibold text-foreground">{item.q}</dt>
                <dd className="mt-2 text-sm text-pretty text-muted-foreground">{item.a}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : null}

      {guides.length > 0 ? (
        <Section id="guides" eyebrow="Guides" title={`Go deeper with ${product.name}.`}>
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
          eyebrow="Related in Noesis"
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
          eyebrow={waitlist.eyebrow}
          title={waitlist.title}
          lead={waitlist.lead}
        >
          <div className="max-w-2xl">
            <WaitlistForm productSlug={product.slug} productName={product.name} status={product.status} />
          </div>
        </Section>
      ) : (
        <CtaBand title={`Get started with ${product.name} by Noesis.`} lead={product.oneLiner}>
          {renderCta(product.cta, 'primary')}
          {product.secondaryCta ? renderCta(product.secondaryCta, 'secondary') : null}
        </CtaBand>
      )}
    </>
  );
}

