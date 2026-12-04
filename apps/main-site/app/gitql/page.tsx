import { Bullets, ButtonLink, CodeBlock, PageHero, Section } from '../../components/blocks';
import { GitqlIllustration } from '../../components/illustrations';
import { pageMetadata } from '../../components/seo';
import { gitqlPage, products } from '../../content/marketing';
import { gitqlQuickstartSnippet } from '../../content/snippets';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/gitql', gitqlPage.title, gitqlPage.description);

const gitql = products.find((p) => p.slug === 'gitql');

export default function GitqlProductPage() {
  return (
    <>
      <PageHero title={gitqlPage.title} lead={gitqlPage.lead}>
        {gitql?.status === 'early-access' ? (
          <span className="rounded-full border border-border px-3 py-1 text-sm text-muted-foreground">
            Early access
          </span>
        ) : null}
        <ButtonLink href="/contact">Request access</ButtonLink>
      </PageHero>
      <Section title="How it works" alt>
        <div className="grid items-center gap-8 md:grid-cols-2">
          <Bullets items={gitqlPage.points} />
          <GitqlIllustration />
        </div>
      </Section>
      <Section title="One workflow, four engines">
        <ul className="flex flex-wrap gap-2" aria-label="Supported database engines">
          {gitqlPage.engines.map((e) => (
            <li key={e} className="rounded-full border border-border px-3 py-1 text-sm">
              {e}
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-2xl">{gitqlPage.engineNote}</p>
      </Section>
      <Section title="A first session" alt>
        <CodeBlock code={gitqlQuickstartSnippet} label="Track a PostgreSQL database" />
      </Section>
      <Section title="For teams">
        <p className="max-w-2xl">{gitqlPage.team}</p>
      </Section>
      <Section title="Availability" alt>
        <p className="max-w-2xl">{gitqlPage.access}</p>
        <div className="mt-4">
          <ButtonLink href="/contact" variant="secondary">
            Get in touch
          </ButtonLink>
        </div>
      </Section>
    </>
  );
}
