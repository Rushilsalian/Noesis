import { Bullets, ButtonLink, CtaBand, PageHero, Section } from '../../components/blocks';
import { ProductCard } from '../../components/product-card';
import { pageMetadata } from '../../components/seo';
import { getBrandRegistry } from '../../lib/registry';
import { GITHUB_URL, webAppLinks } from '../../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/open-source',
  'Open source',
  'Lineage by Noesis, the Embed SDK, and our commitment to open-source tooling.',
);

const COMMITMENTS = [
  'Lineage CLI and local viewer are licensed under Apache-2.0 and never upload anything unless you run an explicit share command.',
  'The Lineage MCP server is Apache-2.0 too. It runs locally over stdio and has no share tool, so an agent cannot upload your schema.',
  'The noesis-embed React and web component SDK is open source under Apache-2.0 so you can inspect every token and request.',
  'Future developer tools will ship open source wherever local execution and auditability help teams adopt them.',
] as const;

export default function OpenSourcePage() {
  const registry = getBrandRegistry();
  const openSourceProducts = registry.products.filter((p) => p.openSource);

  return (
    <>
      <PageHero
        eyebrow="Open source"
        title="Built in the open where it matters."
        lead="Local-first CLI tools and client SDKs belong in the open so engineering teams can inspect, audit and run them without lock-in."
        actions={
          <>
            <ButtonLink href={GITHUB_URL} external arrow>
              View Noesis on GitHub
            </ButtonLink>
            <ButtonLink href={webAppLinks.lineageViewer} variant="secondary">
              Open Lineage viewer
            </ButtonLink>
          </>
        }
      />

      <Section
        id="projects"
        eyebrow="Apache-2.0 repositories"
        title="Open-source products today."
        lead="Generated from the studio registry."
      >
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {openSourceProducts.map((p) => (
            <li key={p.slug} className="flex">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </Section>

      <Section id="principles" tone="muted" eyebrow="Why open source" title="Inspectable by default.">
        <Bullets items={COMMITMENTS} />
      </Section>

      <CtaBand
        title="Inspect the code or try the tools."
        lead="Every open-source package is available on GitHub under Apache-2.0."
      >
        <ButtonLink href={GITHUB_URL} external arrow>
          GitHub repository
        </ButtonLink>
        <ButtonLink href="/products" variant="secondary">
          All products
        </ButtonLink>
      </CtaBand>
    </>
  );
}

