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
  Steps,
} from '../components/blocks';
import { GitqlIllustration } from '../components/illustrations';
import { LAB_DESCRIPTION, LabList } from '../components/lab';
import { getLineColour } from '../components/line-colour';
import { Plans } from '../components/plans';
import { homeMetadata } from '../components/seo';
import { RouteMap } from '../components/visuals/route-map';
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
        <Container className="pt-12 pb-10 sm:pt-16 sm:pb-14">
          <div className="grid gap-x-16 gap-y-6 lg:grid-cols-[1.5fr_1fr] lg:items-end">
            <h1 id="page-title" className="mk-display">
              Know your way around your database.
            </h1>
            <div>
              <p className="max-w-xl text-lg text-pretty text-muted-foreground">{STUDIO_DESCRIPTION}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink href="/products/lineage" arrow>
                  Map your database
                </ButtonLink>
                <ButtonLink href={webAppLinks.console} variant="secondary">
                  Open console
                </ButtonLink>
              </div>
            </div>
          </div>
          <div className="mk-paper mt-10 bg-transparent sm:mt-12">
            <RouteMap />
          </div>
        </Container>
      </Band>

      <Section
        id="products"
        title="Three lines. Take the one you need."
        lead="Focused tools for the SQL databases teams already run. Each one is read-only or local-first by default and clear about what it touches."
      >
        <ul className="grid gap-14 sm:gap-16">
          {core.map((p) => {
            const line = getLineColour(p.slug);
            return (
              <li key={p.slug} className="grid gap-x-12 gap-y-7 lg:grid-cols-[17rem_1fr]">
                <div>
                  <h3
                    className={cn(
                      'w-fit rounded-md px-3 py-1 text-h2 text-background',
                      line.bg,
                    )}
                  >
                    {p.name}
                  </h3>
                  <p className="mt-3 text-pretty">{p.oneLiner}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <ArrowLink href={`/products/${p.slug}`}>Explore {p.name}</ArrowLink>
                    <StatusBadge status={p.status} />
                  </div>
                </div>
                <Steps steps={p.steps} lineClass={line.bg} compact />
              </li>
            );
          })}
        </ul>
      </Section>

      {embed ? (
        <Band tone="embed" labelledBy="embed-title">
          <Container className="grid gap-12 py-16 sm:py-24 lg:grid-cols-2 lg:items-center lg:gap-16">
            <div>
              <h2 id="embed-title" className="text-h1">
                {embed.headline}
              </h2>
              <p className="mt-5 text-lg text-pretty text-muted-foreground">{embed.problem}</p>
              <div className="mt-8">
                <Bullets items={embed.trustPoints} />
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <ButtonLink href={`/products/${embed.slug}`} arrow>
                  See how Embed works
                </ButtonLink>
                <ArrowLink href={webAppLinks.embedDocs}>Embed documentation</ArrowLink>
              </div>
            </div>
            <div className="grid min-w-0 gap-5">
              <TenantDemo />
              <CodeBlock label="The whole integration, in React" code={embedReactSnippet} />
            </div>
          </Container>
        </Band>
      ) : null}

      {gitql ? (
        <Section id="gitql" title={gitql.headline} lead={gitql.problem}>
          <div className="grid gap-8 lg:grid-cols-2">
            <GitqlIllustration />
            <CodeBlock label="Put a PostgreSQL schema under version control" code={gitqlQuickstartSnippet} />
          </div>
          <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
            <Bullets items={gitql.trustPoints} />
            <ButtonLink href={`/products/${gitql.slug}#waitlist`} className="w-fit" arrow>
              Join the beta
            </ButtonLink>
          </div>
        </Section>
      ) : null}

      <Section
        id="plans"
        tone="muted"
        title="Small and honest pricing."
        lead="The Lineage CLI is free and open source, and the Lineage app has a free tier. Embed uses transparent monthly INR plans. GitQL is free during the beta."
      >
        <Plans />
      </Section>

      <Section id="principles" title="House rules, on every product.">
        <dl className="grid">
          {STUDIO_PRINCIPLES.map((p) => (
            <div key={p.title} className="grid gap-x-12 gap-y-1 border-t border-border py-5 md:grid-cols-[20rem_1fr]">
              <dt className="text-h3 font-semibold">{p.title}</dt>
              <dd className="max-w-2xl text-pretty text-muted-foreground">{p.body}</dd>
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
