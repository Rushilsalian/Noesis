import { Bullets, ButtonLink, CodeBlock, PageHero, Section } from '../../../components/marketing/blocks';
import { EmbedIllustration } from '../../../components/marketing/illustrations';
import { pageMetadata } from '../../../components/marketing/seo';
import { embedPage } from '../../../content/marketing';
import { embedMintSnippet, embedReactSnippet } from '../../../content/snippets';
import { GITHUB_URL } from '../../../lib/marketing/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/embed', embedPage.title, embedPage.description);

export default function EmbedProductPage() {
  return (
    <>
      <PageHero title={embedPage.title} lead={embedPage.lead}>
        <ButtonLink href="/docs/embed">Read the docs</ButtonLink>
        <ButtonLink href="/app" variant="secondary">
          Open console
        </ButtonLink>
      </PageHero>
      <Section title="Tenant isolation by design" alt>
        <div className="grid items-center gap-8 md:grid-cols-2">
          <Bullets items={embedPage.points} />
          <EmbedIllustration />
        </div>
      </Section>
      <Section title="How it looks in code">
        <div className="grid gap-6 lg:grid-cols-2">
          <CodeBlock label="1. Mint a token on your server" code={embedMintSnippet} />
          <CodeBlock label="2. Render the dashboard in your app" code={embedReactSnippet} />
        </div>
      </Section>
      <Section title="Install" alt>
        <p className="max-w-2xl">{embedPage.install}</p>
        <div className="mt-4">
          <ButtonLink href={`${GITHUB_URL}#readme`} variant="secondary" external>
            Read the README
          </ButtonLink>
        </div>
      </Section>
    </>
  );
}
