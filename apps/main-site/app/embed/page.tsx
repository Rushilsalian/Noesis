import { Bullets, ButtonLink, CodeBlock, CtaBand, FeatureGrid, PageHero, Section, Steps } from '../../components/blocks';
import { EmbedIllustration } from '../../components/illustrations';
import { pageMetadata } from '../../components/seo';
import { embedFeatures, embedPage, embedSteps } from '../../content/marketing';
import { embedMintSnippet, embedReactSnippet } from '../../content/snippets';
import { GITHUB_URL, webAppLinks } from '../../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/embed', embedPage.title, embedPage.description);

export default function EmbedProductPage() {
  return (
    <>
      <PageHero
        eyebrow="Noesis Embed"
        title="Dashboards inside your product."
        lead={embedPage.lead}
        actions={
          <>
            <ButtonLink href={webAppLinks.embedDocs} arrow>
              Read the docs
            </ButtonLink>
            <ButtonLink href={webAppLinks.console} variant="secondary">
              Open console
            </ButtonLink>
          </>
        }
        visual={<EmbedIllustration />}
      />
      <Section
        id="features"
        eyebrow="What it does"
        title="Customer-facing analytics, without building it."
        lead="Connect a database, define datasets once, build dashboards visually and drop them into your app."
      >
        <FeatureGrid features={embedFeatures} />
      </Section>
      <Section id="how" tone="muted" eyebrow="How it works" title="From database to dashboard in three steps.">
        <Steps steps={embedSteps} />
      </Section>
      <Section id="isolation" eyebrow="Security" title="Tenant isolation by design.">
        <div className="grid items-start gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <Bullets items={embedPage.points} />
          <CodeBlock label="1. Mint a token on your server" code={embedMintSnippet} />
        </div>
      </Section>
      <Section id="code" tone="muted" eyebrow="Developer experience" title="A few lines in your app.">
        <div className="max-w-3xl">
          <CodeBlock label="2. Render the dashboard in your app" code={embedReactSnippet} />
        </div>
      </Section>
      <CtaBand title="Ship dashboards your customers trust." lead={embedPage.install}>
        <ButtonLink href={`${GITHUB_URL}#readme`} external arrow>
          Read the README
        </ButtonLink>
        <ButtonLink href="/contact" variant="secondary">
          Contact
        </ButtonLink>
      </CtaBand>
    </>
  );
}
