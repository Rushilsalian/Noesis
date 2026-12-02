import { Bullets, ButtonLink, PageHero, Section } from '../../components/blocks';
import { LineageIllustration } from '../../components/illustrations';
import { pageMetadata } from '../../components/seo';
import { lineagePage } from '../../content/marketing';
import { GITHUB_URL, webAppLinks } from '../../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/lineage', lineagePage.title, lineagePage.description);

export default function LineageProductPage() {
  return (
    <>
      <PageHero title={lineagePage.title} lead={lineagePage.lead}>
        <ButtonLink href={webAppLinks.lineageViewer}>Open a lineage file</ButtonLink>
        <ButtonLink href={GITHUB_URL} variant="secondary" external>
          View on GitHub
        </ButtonLink>
      </PageHero>
      <Section title="How it works" alt>
        <div className="grid items-center gap-8 md:grid-cols-2">
          <Bullets items={lineagePage.points} />
          <LineageIllustration />
        </div>
      </Section>
      <Section title="Install">
        <p className="max-w-2xl">{lineagePage.install}</p>
        <div className="mt-4">
          <ButtonLink href={`${GITHUB_URL}#readme`} variant="secondary" external>
            Read the README
          </ButtonLink>
        </div>
      </Section>
    </>
  );
}
