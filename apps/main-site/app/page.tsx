import Link from 'next/link';
import { STUDIO_DESCRIPTION, STUDIO_PRINCIPLES, STUDIO_TAGLINE } from '@noesis/shared';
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
  Section,
} from '../components/blocks';
import { EmbedIllustration } from '../components/illustrations';
import { Plans } from '../components/plans';
import { ProductCard } from '../components/product-card';
import { pageMetadata } from '../components/seo';
import { HeroVisual, ProcedureCard } from '../components/visuals/hero-visual';
import { embedReactSnippet } from '../content/snippets';
import { getBrandRegistry, getProductBySlug, groupProductsByFamily } from '../lib/registry';
import { webAppLinks } from '../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/', null, STUDIO_DESCRIPTION);

export default function HomePage() {
  const registry = getBrandRegistry();
  const groups = groupProductsByFamily(registry);
  const featuredEmbed = getProductBySlug('embed', registry);
  const featuredLineage = getProductBySlug('lineage', registry);

  return (
    <>
      <DarkBand
        labelledBy="page-title"
        className="relative overflow-hidden bg-cover bg-center"
        style={{ backgroundImage: "linear-gradient(to bottom, rgba(10, 12, 16, 0.72), rgba(10, 12, 16, 0.92)), url('/images/company-overview-bg.jpg')" }}
      >
        <Container className="pt-16 pb-16 sm:pt-24 sm:pb-24">
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow className="inline-flex rounded-full border border-border bg-card/60 px-3 py-1 font-sans">
              Noesis · Product Studio
            </Eyebrow>
            <h1
              id="page-title"
              className="mk-display mt-7 text-[length:calc(var(--text-display)*0.82)] text-balance sm:text-display lg:text-[length:calc(var(--text-display)*1.3)] lg:leading-[1.02]"
            >
              {STUDIO_TAGLINE}
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
              {STUDIO_DESCRIPTION}{' '}
              <span className="text-foreground">
                From Greek <em>noesis</em> — pure understanding.
              </span>
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/products" arrow>
                Explore all {registry.products.length} products
              </ButtonLink>
              <ButtonLink href={webAppLinks.console} variant="secondary">
                Open console
              </ButtonLink>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-small text-muted-foreground">
              {groups.map(({ family }) => (
                <li key={family.slug} className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={cn('size-1.5 rounded-full', getFamilyAccent(family.slug).bgClass)}
                  />
                  <Link href={`/families/${family.slug}`} className="hover:text-foreground">
                    {family.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-14 sm:mt-20">
            <HeroVisual />
          </div>
        </Container>
      </DarkBand>

      <Section
        id="products"
        eyebrow="Products by family"
        title="Focused tools, one studio standard."
        lead="Every Noesis product has its own short name and turns something complex into work that is clear, traceable and trustworthy."
      >
        <div className="space-y-14">
          {groups.map(({ family, products }) => {
            const accent = getFamilyAccent(family.slug);
            return (
              <div key={family.slug} className="space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-border pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span aria-hidden="true" className={cn('size-2.5 rounded-full', accent.bgClass)} />
                      <h3 className="font-display text-h2 font-medium text-foreground">{family.name}</h3>
                    </div>
                    <p className="text-sm text-muted-foreground">{family.promise}</p>
                  </div>
                  <ArrowLink href={`/families/${family.slug}`}>Explore {family.name}</ArrowLink>
                </div>
                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {products.map((p) => (
                    <li key={p.slug} className="flex">
                      <ProductCard product={p} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </Section>

      {featuredEmbed ? (
        <Section
          id="featured"
          tone="muted"
          eyebrow="Featured live product"
          title={featuredEmbed.headline}
          lead={featuredEmbed.problem}
        >
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <ProductLockup slug={featuredEmbed.slug} name={featuredEmbed.name} family={featuredEmbed.family} />
            <StatusBadge status={featuredEmbed.status} />
          </div>
          <div className="grid items-start gap-12 lg:grid-cols-[1.15fr_1fr]">
            <EmbedIllustration />
            <div className="min-w-0 space-y-6">
              <Bullets items={featuredEmbed.trustPoints} />
              <CodeBlock label="Render the dashboard in your app" code={embedReactSnippet} />
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <ArrowLink href={`/products/${featuredEmbed.slug}`}>Explore {featuredEmbed.name}</ArrowLink>
                <ArrowLink href={webAppLinks.embedDocs}>Embed documentation</ArrowLink>
              </div>
            </div>
          </div>
        </Section>
      ) : null}

      {featuredLineage ? (
        <Section
          id="open-source-spotlight"
          eyebrow="Built in the open"
          title={featuredLineage.headline}
          lead={featuredLineage.oneLiner}
        >
          <div className="grid items-start gap-12 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <ProductLockup slug={featuredLineage.slug} name={featuredLineage.name} family={featuredLineage.family} />
                <StatusBadge status={featuredLineage.status} />
              </div>
              <p className="text-pretty text-muted-foreground">{featuredLineage.problem}</p>
              <Bullets items={featuredLineage.trustPoints} />
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <ArrowLink href={`/products/${featuredLineage.slug}`}>Explore {featuredLineage.name}</ArrowLink>
                <ArrowLink href={webAppLinks.lineageViewer}>Open local viewer</ArrowLink>
              </div>
            </div>
            <ProcedureCard />
          </div>
        </Section>
      ) : null}

      <Section
        id="principles"
        tone="muted"
        eyebrow="Shared principles"
        title="How every Noesis product is built."
        lead="Five non-negotiable rules shared across Data, Geo, Developer & AI, and Cloud."
      >
        <ol className="grid gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2 lg:grid-cols-5">
          {STUDIO_PRINCIPLES.map((p, i) => (
            <li key={p.title} className="flex flex-col gap-2.5 bg-card p-6">
              <span aria-hidden="true" className="font-mono text-caption text-primary">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className="text-base font-semibold text-foreground">{p.title}</h3>
              <p className="text-sm text-pretty text-muted-foreground">{p.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section
        id="plans"
        eyebrow="Pricing"
        title="Small and honest pricing."
        lead="Live products use transparent monthly INR plans. Early-access products are free while we build with design partners."
        center
      >
        <Plans />
      </Section>

      <CtaBand
        title="Join early access or start using live tools."
        lead="Explore our live products in the console, or join the early-access waitlist on Terra, Patchwire, Tandem or Nook."
      >
        <ButtonLink href="/products" arrow>
          Browse all products
        </ButtonLink>
        <ButtonLink href="/changelog" variant="secondary">
          Read changelog
        </ButtonLink>
      </CtaBand>
    </>
  );
}
