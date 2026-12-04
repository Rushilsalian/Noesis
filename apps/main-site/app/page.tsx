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
  StatusPill,
} from '../components/blocks';
import { CountUp } from '../components/count-up';
import { FeatureIcon } from '../components/icons';
import { AtlasIllustration, EmbedIllustration, GitqlIllustration } from '../components/illustrations';
import { Plans } from '../components/plans';
import { ProductCard } from '../components/product-card';
import { pageMetadata } from '../components/seo';
import { heroLineage } from '../components/visuals/generated';
import { HeroVisual, ProcedureCard } from '../components/visuals/hero-visual';
import {
  atlasLaunch,
  embedPage,
  fit,
  hero,
  mission,
  products,
  proofFacts,
  proofFigures,
  trust,
} from '../content/marketing';
import { embedReactSnippet } from '../content/snippets';
import { webAppLinks } from '../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/', null, mission.body);

const lineagePoints = [
  'Run one command against your database. Nothing is sent to us.',
  'Get an interactive map of tables, views and stored procedures, and how data flows between them.',
  'Click any procedure to see the tables it reads and writes and the business rules inside it.',
  'Search, filter by schema and export the map. Optionally share a read-only link with your team.',
] as const;

const comingNext = [
  {
    name: 'Noesis Atlas',
    status: 'Coming soon',
    body: `Explore property markets on a map: projects, launches and price trends by micro-market, with every number's source and date. ${atlasLaunch}`,
    href: '/atlas',
    visual: <AtlasIllustration />,
  },
  {
    name: 'GitQL',
    status: 'Early access',
    body: 'Git-style version control for database schemas on PostgreSQL, MySQL, SQL Server and Oracle: commit, diff, branch, merge, plan and apply.',
    href: '/gitql',
    visual: <GitqlIllustration />,
  },
] as const;

export default function HomePage() {
  const scan = heroLineage.scan;
  const scanFigures = [
    { value: scan.tables, label: 'tables' },
    { value: scan.procedures, label: 'stored procedures' },
    { value: scan.edges, label: 'dependencies' },
    { value: scan.rules, label: 'business rules' },
  ];
  return (
    <>
      <DarkBand labelledBy="page-title">
        <Container className="pt-16 pb-16 sm:pt-24 sm:pb-24">
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow className="inline-flex rounded-full border border-border bg-card/60 px-3 py-1 font-sans">
              {hero.eyebrow}
            </Eyebrow>
            <h1
              id="page-title"
              className="mk-display mt-7 text-[length:calc(var(--text-display)*0.78)] text-balance sm:text-display lg:text-[length:calc(var(--text-display)*1.3)] lg:leading-[1.02]"
            >
              {hero.headlineLead} <span className="text-primary">{hero.headlineAccent}</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">{hero.body}</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <ButtonLink href={webAppLinks.lineageViewer} arrow>
                Open a lineage file
              </ButtonLink>
              <ButtonLink href="/embed" variant="secondary">
                Explore Noesis Embed
              </ButtonLink>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-small text-muted-foreground">
              {proofFacts.map((f) => (
                <li key={f} className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="size-1 rounded-full bg-primary" />
                  {f}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-14 sm:mt-20">
            <HeroVisual />
          </div>
        </Container>
      </DarkBand>

      <section aria-label="Noesis in numbers" className="border-b border-border bg-card">
        <Container>
          <ul className="grid grid-cols-2 lg:grid-cols-4">
            {proofFigures.map((f, i) => (
              <li
                key={f.label}
                className={[
                  'flex flex-col gap-1.5 border-border py-8 sm:py-10',
                  i % 2 === 1 ? 'border-l pl-5 sm:pl-8' : 'pr-5',
                  i >= 2 ? 'border-t lg:border-t-0' : '',
                  i === 2 ? 'lg:border-l lg:pl-8' : '',
                ].join(' ')}
              >
                <span className="font-display text-display leading-none font-medium text-foreground">
                  <CountUp value={f.value} />
                </span>
                <span className="mt-1 text-sm text-pretty text-muted-foreground">{f.label}</span>
                <span className="font-mono text-caption text-primary">{f.product}</span>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <Section id="products" eyebrow="Products" title="Four products, one visual language." lead={fit}>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <li key={p.slug} className="flex">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="lineage"
        tone="muted"
        eyebrow="Noesis Lineage · free and open source"
        title="Understand your legacy database."
        lead="Years of business logic sit inside SQL Server stored procedures. Lineage shows which procedure touches which table, so every change stops being a guess."
      >
        <div className="grid items-start gap-12 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
          <div>
            <Bullets items={lineagePoints} />
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-border pt-8">
              {scanFigures.map((f) => (
                <div key={f.label} className="flex flex-col-reverse">
                  <dt className="text-small text-muted-foreground">{f.label}</dt>
                  <dd className="font-display text-h1 font-medium">
                    <CountUp value={f.value} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-caption text-muted-foreground">
              Counts from the sample scan in the CLI test fixtures.
            </p>
            <div className="mt-8">
              <ArrowLink href="/lineage">Learn about Noesis Lineage</ArrowLink>
            </div>
          </div>
          <ProcedureCard />
        </div>
      </Section>

      <Section id="embed" eyebrow="Noesis Embed" title="Dashboards inside your product." lead={embedPage.lead}>
        <div className="grid items-start gap-12 lg:grid-cols-[1.15fr_1fr]">
          <EmbedIllustration />
          <div className="min-w-0">
            <Bullets items={embedPage.points} />
            <div className="mt-8">
              <CodeBlock label="Render the dashboard in your app" code={embedReactSnippet} />
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <ArrowLink href="/embed">Learn about Noesis Embed</ArrowLink>
              <ArrowLink href={webAppLinks.embedDocs}>Embed documentation</ArrowLink>
            </div>
          </div>
        </div>
      </Section>

      <Section
        id="next"
        tone="muted"
        eyebrow="On the way"
        title="Property markets on a map. Schemas under version control."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          {comingNext.map((p) => (
            <article
              key={p.name}
              className="flex flex-col gap-5 rounded-xl border border-border bg-background p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-h2 font-medium">{p.name}</h3>
                <StatusPill>{p.status}</StatusPill>
              </div>
              <p className="text-pretty text-muted-foreground">{p.body}</p>
              <div className="mt-auto">{p.visual}</div>
              <ArrowLink href={p.href}>Learn about {p.name}</ArrowLink>
            </article>
          ))}
        </div>
      </Section>

      <Section id="trust" eyebrow="Trust and security" title="Your data stays yours.">
        <ul className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {trust.map((t) => (
            <li key={t.title} className="flex flex-col gap-3 bg-card p-6 sm:p-7">
              <FeatureIcon name={t.icon} className="size-5 text-primary" />
              <h3 className="text-h3 font-semibold">{t.title}</h3>
              <p className="text-sm text-pretty text-muted-foreground">{t.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="plans"
        tone="muted"
        eyebrow="Plans"
        title="Start free. Grow when your customers do."
        lead="Lineage is free and open source. Embed has a free plan for development and monthly plans in INR. Atlas is a subscription per city."
        center
      >
        <Plans />
      </Section>

      <CtaBand title="See your data clearly." lead={mission.body}>
        <ButtonLink href={webAppLinks.console} arrow>
          Open console
        </ButtonLink>
        <ButtonLink href="/contact" variant="secondary">
          Contact
        </ButtonLink>
      </CtaBand>
    </>
  );
}
