import { Container, PageHero } from '../../components/blocks';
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
          <div className="space-y-16">
            {CASE_STUDIES.map((study) => (
              <article
                key={study.slug}
                id={study.slug}
                className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-10"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time dateTime={study.date} className="font-mono text-caption text-muted-foreground">
                    {study.date}
                  </time>
                  <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-caption text-muted-foreground">
                    Case Study #1
                  </span>
                </div>

                <h2 className="mt-4 font-display text-h1 font-medium text-foreground">{study.title}</h2>
                <p className="mt-3 text-lg font-medium text-foreground/90">{study.challenge.headline}</p>

                <div className="mt-6 space-y-4 text-base leading-relaxed text-muted-foreground">
                  {study.challenge.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </div>

                <div className="mt-8 border-t border-border pt-8">
                  <h3 className="font-display text-h2 font-medium text-foreground">Why did this happen?</h3>
                  <p className="mt-2 text-base text-muted-foreground">{study.whyItHappened.intro}</p>
                  <ul className="mt-4 space-y-3 text-base text-muted-foreground">
                    {study.whyItHappened.reasons.map((reason) => (
                      <li key={reason.title} className="flex gap-3">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                        <span>
                          <strong className="font-medium text-foreground">{reason.title}:</strong> {reason.description}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8 border-t border-border pt-8">
                  <h3 className="font-display text-h2 font-medium text-foreground">{study.solution.title}</h3>
                  <p className="mt-2 text-base text-muted-foreground">{study.solution.intro}</p>
                  <ol className="mt-4 space-y-3 text-base text-muted-foreground">
                    {study.solution.capabilities.map((cap, idx) => (
                      <li key={cap.title} className="flex gap-3">
                        <span className="font-mono text-sm font-medium text-primary">{idx + 1}.</span>
                        <span>
                          <strong className="font-medium text-foreground">{cap.title}:</strong> {cap.description}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="mt-8 border-t border-border pt-8">
                  <h3 className="font-display text-h2 font-medium text-foreground">The outcome</h3>
                  <div className="mt-3 space-y-4 text-base leading-relaxed text-muted-foreground">
                    {study.outcome.paragraphs.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                  <div className="mt-6 rounded-lg border border-border bg-background p-4">
                    <p className="text-base text-foreground">
                      <strong className="font-semibold">The key takeaway:</strong> {study.outcome.takeaway}
                    </p>
                  </div>
                </div>

                <div className="mt-8 border-t border-border pt-6">
                  <div className="flex flex-wrap gap-2">
                    {study.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-caption text-muted-foreground"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-8 border-t border-border pt-8">
                  <h3 className="font-display text-h3 font-medium text-foreground">
                    Referenced backlinks &amp; platform posts
                  </h3>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {study.references.map((ref) => (
                      <a
                        key={ref.url}
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        <span>{ref.platform}</span>
                        <span className="text-muted-foreground">·</span>
                        <span>{ref.label}</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                    ))}
                  </div>

                  {study.linkedinEmbed ? (
                    <div className="mt-6 overflow-x-auto">
                      <iframe
                        src={study.linkedinEmbed.src}
                        height={study.linkedinEmbed.height}
                        width={study.linkedinEmbed.width}
                        frameBorder="0"
                        allowFullScreen
                        title={study.linkedinEmbed.title}
                        className="max-w-full rounded-lg border border-border bg-background"
                      />
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
