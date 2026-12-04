import { Bullets, ButtonLink, CodeBlock, CtaBand, FeatureGrid, PageHero, Section, StatusPill } from '../../components/blocks';
import { GitqlIllustration } from '../../components/illustrations';
import { pageMetadata } from '../../components/seo';
import { gitqlFeatures, gitqlPage, products } from '../../content/marketing';
import { gitqlQuickstartSnippet } from '../../content/snippets';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/gitql', gitqlPage.title, gitqlPage.description);

const gitql = products.find((p) => p.slug === 'gitql');

export default function GitqlProductPage() {
  return (
    <>
      <PageHero
        eyebrow="GitQL"
        status={gitql?.status === 'early-access' ? <StatusPill>Early access</StatusPill> : null}
        title="Version control for database schemas."
        lead={gitqlPage.lead}
        actions={
          <ButtonLink href="/contact" arrow>
            Request access
          </ButtonLink>
        }
        visual={<GitqlIllustration />}
      />
      <Section id="features" eyebrow="What it does" title="The Git workflow, for your schema.">
        <FeatureGrid features={gitqlFeatures} columns={4} />
      </Section>
      <Section id="how" tone="muted" eyebrow="How it works" title="Commit, diff, plan, apply.">
        <div className="grid items-start gap-12 lg:grid-cols-[1fr_1fr] lg:gap-16">
          <Bullets items={gitqlPage.points} />
          <CodeBlock code={gitqlQuickstartSnippet} label="Track a PostgreSQL database" />
        </div>
      </Section>
      <Section id="engines" eyebrow="Engines" title="One workflow, four engines." lead={gitqlPage.engineNote}>
        <div className="grid items-start gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
          <ul className="flex flex-wrap gap-3" aria-label="Supported database engines">
            {gitqlPage.engines.map((e) => (
              <li key={e} className="rounded-md border border-border bg-card px-4 py-2 font-mono text-sm shadow-sm">
                {e}
              </li>
            ))}
          </ul>
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <h3 className="font-display text-h2 font-medium">For teams</h3>
            <p className="mt-3 text-pretty text-muted-foreground">{gitqlPage.team}</p>
          </div>
        </div>
      </Section>
      <CtaBand title="Try GitQL early." lead={gitqlPage.access}>
        <ButtonLink href="/contact" arrow>
          Get in touch
        </ButtonLink>
      </CtaBand>
    </>
  );
}
