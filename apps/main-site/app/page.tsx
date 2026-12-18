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
import { LAB_DESCRIPTION, LabList } from '../components/lab';
import { Plans } from '../components/plans';
import { ProductCard } from '../components/product-card';
import { pageMetadata } from '../components/seo';
import { HeroVisual, ProcedureCard } from '../components/visuals/hero-visual';
import { embedReactSnippet, gitqlQuickstartSnippet } from '../content/snippets';
import { getBrandRegistry, getCoreProducts, getLabProducts, getProductBySlug } from '../lib/registry';
import { webAppLinks } from '../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/', null, STUDIO_DESCRIPTION);

export default function HomePage() {
  const registry = getBrandRegistry();
  const core = getCoreProducts(registry);
  const lab = getLabProducts(registry);
  const featuredEmbed = getProductBySlug('embed', registry);
  const featuredLineage = getProductBySlug('lineage', registry);
  const featuredGitql = getProductBySlug('gitql', registry);

  return (
    <>
      <DarkBand
        labelledBy="page-title"
        className="relative overflow-hidden bg-cover bg-center"
        style={{ backgroundImage: "linear-gradient(to bottom, color-mix(in oklab, var(--background) 72%, transparent), color-mix(in oklab, var(--background) 92%, transparent)), url('/images/company-overview-bg.jpg')" }}
      >
        <Container className="pt-16 pb-16 sm:pt-24 sm:pb-24">
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow className="inline-flex rounded-full border border-border bg-card/60 px-3 py-1 font-sans">
              Noesis · Database tools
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
                Explore products
              </ButtonLink>
              <ButtonLink href={webAppLinks.console} variant="secondary">
                Open console
              </ButtonLink>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-small text-muted-foreground">
              {core.map((p) => (
                <li key={p.slug} className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={cn('size-1.5 rounded-full', getFamilyAccent(p.family).bgClass)}
                  />
                  <Link href={`/products/${p.slug}`} className="hover:text-foreground">
                    {p.name}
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
        eyebrow="Core products"
        title="Map it, version it, share it."
        lead="Three focused tools for the SQL databases teams already run. Each one is read-only or local-first by default and clear about what it touches."
      >
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {core.map((p) => (
            <li key={p.slug} className="flex">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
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

      {featuredGitql ? (
        <Section
          id="gitql-spotlight"
          tone="muted"
          eyebrow="Now in beta"
          title={featuredGitql.headline}
          lead={featuredGitql.problem}
        >
          <div className="grid items-start gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <ProductLockup slug={featuredGitql.slug} name={featuredGitql.name} family={featuredGitql.family} />
                <StatusBadge status={featuredGitql.status} />
              </div>
              <Bullets items={featuredGitql.trustPoints} />
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <ArrowLink href={`/products/${featuredGitql.slug}`}>Explore {featuredGitql.name}</ArrowLink>
                <ArrowLink href={`/products/${featuredGitql.slug}#waitlist`}>Join the beta</ArrowLink>
              </div>
            </div>
            <div className="min-w-0">
              <CodeBlock label="Put a PostgreSQL schema under version control" code={gitqlQuickstartSnippet} />
            </div>
          </div>
        </Section>
      ) : null}

      {lab.length > 0 ? (
        <Section id="lab" eyebrow="Noesis Lab · in R&D" title="What we are researching next." lead={LAB_DESCRIPTION}>
          <LabList products={lab} />
          <div className="mt-6">
            <ArrowLink href="/lab">About Noesis Lab</ArrowLink>
          </div>
        </Section>
      ) : null}

      <Section
        id="principles"
        tone="muted"
        eyebrow="Shared principles"
        title="How every Noesis product is built."
        lead="Five non-negotiable rules shared by every Noesis product, including the ones still in the Lab."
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
        lead="The Lineage CLI is free and open source, and the Lineage app has a free tier. Embed uses transparent monthly INR plans. GitQL is free during the beta."
        center
      >
        <Plans />
      </Section>

      <CtaBand
        title="Start with a core product."
        lead="Open the console for Embed and the Lineage viewer, or join the GitQL beta."
      >
        <ButtonLink href="/products" arrow>
          Explore products
        </ButtonLink>
        <ButtonLink href="/products/gitql#waitlist" variant="secondary">
          Join the GitQL beta
        </ButtonLink>
      </CtaBand>
    </>
  );
}
