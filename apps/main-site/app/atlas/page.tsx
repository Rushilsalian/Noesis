import { ButtonLink, CtaBand, FeatureGrid, PageHero, Section, StatusPill } from '../../components/blocks';
import { AtlasIllustration } from '../../components/illustrations';
import { pageMetadata } from '../../components/seo';
import { atlasAudience, atlasFeatures, atlasLaunch, atlasPage, products } from '../../content/marketing';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/atlas', atlasPage.title, atlasPage.description);

const atlas = products.find((p) => p.slug === 'atlas');

export default function AtlasProductPage() {
  return (
    <>
      <PageHero
        eyebrow="Noesis Atlas"
        status={atlas?.status === 'coming-soon' ? <StatusPill>Coming soon</StatusPill> : null}
        title="Property markets on a map."
        lead={atlasPage.lead}
        actions={
          <ButtonLink href="/contact" arrow>
            Get in touch
          </ButtonLink>
        }
        visual={<AtlasIllustration />}
      />
      <Section
        id="features"
        eyebrow="What it will do"
        title="Micro-markets, launches and price trends."
        lead={atlasLaunch}
      >
        <FeatureGrid features={atlasFeatures} columns={4} />
      </Section>
      <Section id="audience" tone="muted" eyebrow="Who it is for" title="Built for land, lending and launch decisions.">
        <p className="max-w-3xl text-lg text-pretty">{atlasAudience}</p>
      </Section>
      <CtaBand title="Licensed data only." lead={atlasPage.licence}>
        <ButtonLink href="/contact" arrow>
          Get in touch
        </ButtonLink>
      </CtaBand>
    </>
  );
}
