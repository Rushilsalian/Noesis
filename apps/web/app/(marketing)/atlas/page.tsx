import { ButtonLink, PageHero, Section } from '../../../components/marketing/blocks';
import { AtlasIllustration } from '../../../components/marketing/illustrations';
import { pageMetadata } from '../../../components/marketing/seo';
import { atlasPage, products } from '../../../content/marketing';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/atlas', atlasPage.title, atlasPage.description);

const atlas = products.find((p) => p.slug === 'atlas');

export default function AtlasProductPage() {
  return (
    <>
      <PageHero title={atlasPage.title} lead={atlasPage.lead}>
        {atlas?.status === 'coming-soon' ? (
          <span className="rounded-full border border-border px-3 py-1 text-sm text-muted">
            Coming soon
          </span>
        ) : null}
        <ButtonLink href="/contact" variant="secondary">
          Get in touch
        </ButtonLink>
      </PageHero>
      <Section title="Who it is for" alt>
        <div className="grid items-center gap-8 md:grid-cols-2">
          <p>{atlas?.audience}.</p>
          <AtlasIllustration />
        </div>
      </Section>
      <Section title="Licensed data only">
        <p className="max-w-2xl">{atlasPage.licence}</p>
      </Section>
    </>
  );
}
