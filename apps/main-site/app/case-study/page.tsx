import { Container, PageHero } from '../../components/blocks';
import { CaseStudyList } from '../../components/case-study-list';
import { pageMetadata } from '../../components/seo';
import { CASE_STUDIES } from '../../content/case-studies';

export const dynamic = 'force-static';
export const metadata = pageMetadata(
  '/case-study',
  'Case Study',
  'Real-world engineering case studies on SQL Server dependency lineage, environment drift, and production readiness.',
);

export default function CaseStudyPage() {
  return (
    <>
      <PageHero
        eyebrow="Case Study"
        title="Real-world engineering stories."
        lead="How teams catch hidden database dependencies, environment drift, and production risks before release."
      />

      <section aria-label="Case studies" className="py-16 sm:py-24">
        <Container narrow>
          <CaseStudyList studies={CASE_STUDIES} />
        </Container>
      </section>
    </>
  );
}
