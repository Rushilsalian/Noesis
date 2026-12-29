import type { Metadata } from 'next';
import Link from 'next/link';
import { STUDIO_DESCRIPTION, STUDIO_PRINCIPLES } from '@noesis/shared';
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
  Section,
} from '../components/blocks';
import { LAB_DESCRIPTION, LabList } from '../components/lab';
import { getLineColour } from '../components/line-colour';
import { Plans } from '../components/plans';
import { PlayNoesisSection } from '../components/play-noesis';
import { homeMetadata } from '../components/seo';
import { ColumnTrace, LineageViewerShot } from '../components/visuals/lineage-viewer';
import { RouteMap } from '../components/visuals/route-map';
import { SchemaTimeline } from '../components/visuals/schema-timeline';
import { TenantDemo } from '../components/visuals/tenant-demo';
import { embedReactSnippet, gitqlQuickstartSnippet } from '../content/snippets';
import { getBrandRegistry, getCoreProducts, getLabProducts, getProductBySlug } from '../lib/registry';
import { webAppLinks } from '../lib/site-config';

export const dynamic = 'force-static';
export const metadata: Metadata = homeMetadata();

export default function HomePage() {
  const registry = getBrandRegistry();
  const core = getCoreProducts(registry);
  const lab = getLabProducts(registry);
  const embed = getProductBySlug('embed', registry);
  const gitql = getProductBySlug('gitql', registry);

  return (
    <>
      <Band labelledBy="page-title">
        <Container className="grid gap-x-10 gap-y-6 pt-12 pb-10 sm:pt-16 sm:pb-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-end">
          <h1 id="page-title" className="mk-display max-w-[13em]">
            See what breaks before you change it.
          </h1>
          <div>
            <p className="max-w-xl text-pretty text-muted-foreground">{STUDIO_DESCRIPTION}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <ButtonLink href="/products/lineage" arrow>
                Map your database
              </ButtonLink>
              <ButtonLink href={webAppLinks.console} variant="secondary">
                Open console
              </ButtonLink>
            </div>
          </div>
        </Container>
        <div className="border-t border-border bg-card">
          <Container className="py-7">
            <RouteMap />
          </Container>
        </div>
      </Band>

      <Section
        id="products"
        title="Three tools. Use one, or all three."
        lead="Focused tools for the SQL databases teams already run. Each one is read-only or local-first by default and clear about what it touches."
      >
        <ul className="grid gap-x-10 gap-y-10 md:grid-cols-3">
          {core.map((p) => {
            const line = getLineColour(p.slug);
            return (
              <li key={p.slug} className="flex flex-col">
                <span aria-hidden="true" className={cn('h-1', line.bg)} />
                <div className="mt-5 flex items-center justify-between gap-3">
                  <h3 className="text-h2">{p.name}</h3>
                  <StatusBadge status={p.status} />
                </div>
                <p className="mt-2 text-pretty text-muted-foreground md:min-h-18">{p.oneLiner}</p>
                <ol className="mt-4 mb-5 grid text-small">
                  {p.steps.map((step, i) => (
                    <li key={step.title} className="flex gap-3 border-t border-border py-2">
                      <span className="w-3 text-muted-foreground tabular-nums">{i + 1}</span>
                      {step.title}
                    </li>
                  ))}
                </ol>
                <ArrowLink href={`/products/${p.slug}`} className="mt-auto w-fit">
                  Explore {p.name}
                </ArrowLink>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section
        id="lineage"
        tone="muted"
        title="Open any procedure and read what it does."
        lead="Lineage shows reads, writes, callers and the business rules inside. Follow a single column through the SQL that changes it."
      >
        <LineageViewerShot />
        <div className="mt-8">
          <ColumnTrace />
        </div>
      </Section>

      {embed ? (
        <Band tone="embed" labelledBy="embed-title">
          <Container className="py-14 sm:py-20">
            <div className="grid gap-x-16 gap-y-7 lg:grid-cols-2">
              <div>
                <h2 id="embed-title" className="max-w-xl text-h1">
                  {embed.headline}
                </h2>
                <p className="mt-4 max-w-xl text-pretty text-muted-foreground">{embed.problem}</p>
              </div>
              <div>
                <Bullets items={embed.trustPoints} />
                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <ButtonLink href={`/products/${embed.slug}`} arrow>
                    See how Embed works
                  </ButtonLink>
                  <ArrowLink href={webAppLinks.embedDocs}>Embed documentation</ArrowLink>
                </div>
              </div>
            </div>
            <div className="mt-10 grid min-w-0 gap-5 lg:grid-cols-[1.25fr_1fr]">
              <TenantDemo />
              <CodeBlock label="The whole integration, in React" code={embedReactSnippet} />
            </div>
          </Container>
        </Band>
      ) : null}

      {gitql ? (
        <Section id="gitql" title={gitql.headline} lead={gitql.problem}>
          <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
            <SchemaTimeline />
            <div className="flex min-w-0 flex-col gap-8">
              <CodeBlock label="Put a PostgreSQL schema under version control" code={gitqlQuickstartSnippet} />
              <Bullets items={gitql.trustPoints} />
              <ButtonLink href={`/products/${gitql.slug}#waitlist`} className="w-fit" arrow>
                Join the beta
              </ButtonLink>
            </div>
          </div>
        </Section>
      ) : null}

      <PlayNoesisSection />

      <Section
        id="plans"
        tone="muted"
        title="Small and honest pricing."
        lead="The Lineage CLI is free and open source, and the Lineage app has a free tier. Embed uses transparent monthly INR plans. GitQL is free during the beta."
      >
        <Plans />
      </Section>

      <Section id="principles" title="House rules, on every product.">
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-5">
          {STUDIO_PRINCIPLES.map((p) => (
            <div key={p.title} className="border-t border-border pt-4">
              <dt className="font-semibold">{p.title}</dt>
              <dd className="mt-1.5 text-small text-pretty text-muted-foreground">{p.body}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {lab.length > 0 ? (
        <Section id="lab" tone="muted" title="Under construction in Noesis Lab." lead={LAB_DESCRIPTION}>
          <LabList products={lab} />
          <p className="mt-6">
            <Link href="/lab" className="font-semibold underline underline-offset-4">
              About Noesis Lab
            </Link>
          </p>
        </Section>
      ) : null}

      <CtaBand
        title="Start with the map."
        lead="Scan a SQL Server or PostgreSQL database from your own machine. Nothing is uploaded unless you choose to share it."
      >
        <ButtonLink href="/products/lineage#get-started" arrow>
          Get the Lineage CLI
        </ButtonLink>
        <ButtonLink href="/products" variant="secondary">
          Explore products
        </ButtonLink>
      </CtaBand>
    </>
  );
}
