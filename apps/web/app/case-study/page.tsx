import type { Metadata } from 'next';
import { CaseStudyList } from '../../components/case-study-list';
import { CASE_STUDIES } from '../../content/case-studies';
import { STUDIO_ORIGIN } from '../../lib/site';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  // The studio site on www is the canonical home of this page; the app-host copy must not compete with it.
  alternates: { canonical: `${STUDIO_ORIGIN}/case-study` },
  title: 'Case Study | Noesis',
  description:
    'Real-world engineering case studies on SQL Server dependency lineage, environment drift, and production readiness.',
};

export default function CaseStudyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <header className="mb-12">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Case Study</p>
        <h1 className="mt-3 font-display text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
          Real-world engineering stories.
        </h1>
        <p className="mt-3 text-base text-muted-foreground sm:text-lg">
          How teams catch hidden database dependencies, environment drift, and production risks before release.
        </p>
      </header>

      <section aria-label="Case studies">
        <CaseStudyList studies={CASE_STUDIES} />
      </section>
    </main>
  );
}
