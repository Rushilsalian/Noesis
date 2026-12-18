import { Bullets, ButtonLink, CtaBand, PageHero, Section } from '../../components/blocks';
import { ProductCard } from '../../components/product-card';
import { pageMetadata } from '../../components/seo';
import { openSourceCodeLocations, openSourceCommitments } from '../../content/pages';
import { getBrandRegistry } from '../../lib/registry';
import { GITHUB_URL, webAppLinks } from '../../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/open-source',
  'Open source',
  'Lineage by Noesis, the Embed SDK, and our commitment to open-source tooling.',
);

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

      <Section id="code" eyebrow="GitHub" title="Where the code lives.">
        <Bullets items={openSourceCodeLocations} />
        <div className="mt-6">
          <ButtonLink href={GITHUB_URL} external arrow>
            Open github.com/usenoesis/Noesis
          </ButtonLink>
        </div>
      </Section>

      <Section id="principles" tone="muted" eyebrow="Why open source" title="Inspectable by default.">
        <Bullets items={openSourceCommitments} />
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

