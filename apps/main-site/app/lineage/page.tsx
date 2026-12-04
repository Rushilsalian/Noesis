import { Bullets, ButtonLink, CtaBand, FeatureGrid, PageHero, Section, Steps } from '../../components/blocks';
import { LineageIllustration } from '../../components/illustrations';
import { pageMetadata } from '../../components/seo';
import { ProcedureCard } from '../../components/visuals/hero-visual';
import { lineageFeatures, lineagePage, lineageSteps } from '../../content/marketing';
import { GITHUB_URL, webAppLinks } from '../../lib/site-config';

export const dynamic = 'force-static';
export const metadata = pageMetadata('/lineage', lineagePage.title, lineagePage.description);

export default function LineageProductPage() {
  return (
    <>
      <PageHero
        eyebrow="Noesis Lineage · free and open source"
        title="Understand your legacy database."
        lead={lineagePage.lead}
        actions={
          <>
            <ButtonLink href={webAppLinks.lineageViewer} arrow>
              Open a lineage file
            </ButtonLink>
            <ButtonLink href={GITHUB_URL} variant="secondary" external arrow>
              View on GitHub
            </ButtonLink>
          </>
        }
        visual={<LineageIllustration idPrefix="lineage-hero" />}
      />
      <Section
        id="features"
        eyebrow="What it does"
        title="Every table, procedure and rule, on one map."
        lead="Years of business logic sit inside SQL Server stored procedures. Lineage shows what touches what."
      >
        <FeatureGrid features={lineageFeatures} columns={4} />
      </Section>
      <Section id="how" tone="muted" eyebrow="How it works" title="Scan, open, and share only if you choose.">
        <Steps steps={lineageSteps} />
      </Section>
      <Section id="private" eyebrow="Private by default" title="The file stays on your machine.">
        <div className="grid items-start gap-12 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
          <Bullets items={lineagePage.points} />
          <ProcedureCard />
        </div>
      </Section>
      <CtaBand title="Map your SQL Server estate." lead={lineagePage.install}>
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
