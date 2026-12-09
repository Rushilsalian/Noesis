'use client';

import { useState } from 'react';
import type { CaseStudy } from '../content/case-studies';

interface CaseStudyListProps {
  studies: CaseStudy[];
}

export function CaseStudyList({ studies }: CaseStudyListProps) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const selectedStudy = studies.find((s) => s.slug === selectedSlug) ?? null;

  if (selectedStudy) {
    const index = studies.findIndex((s) => s.slug === selectedStudy.slug);
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setSelectedSlug(null)}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          <span aria-hidden="true">←</span>
          <span>All case studies</span>
        </button>

        <article
          id={selectedStudy.slug}
          className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-10"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <time dateTime={selectedStudy.date} className="font-mono text-xs text-muted-foreground">
              {selectedStudy.date}
            </time>
            <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
              Case Study #{index + 1}
            </span>
          </div>

          <h2 className="mt-4 font-display text-2xl font-medium text-foreground sm:text-3xl">
            {selectedStudy.title}
          </h2>
          <p className="mt-3 text-lg font-medium text-foreground/90">{selectedStudy.challenge.headline}</p>

          <div className="mt-6 space-y-4 text-base leading-relaxed text-muted-foreground">
            {selectedStudy.challenge.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>

          <div className="mt-8 border-t border-border pt-8">
            <h3 className="font-display text-xl font-medium text-foreground">Why did this happen?</h3>
            <p className="mt-2 text-base text-muted-foreground">{selectedStudy.whyItHappened.intro}</p>
            <ul className="mt-4 space-y-3 text-base text-muted-foreground">
              {selectedStudy.whyItHappened.reasons.map((reason) => (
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
            <h3 className="font-display text-xl font-medium text-foreground">{selectedStudy.solution.title}</h3>
            <p className="mt-2 text-base text-muted-foreground">{selectedStudy.solution.intro}</p>
            <ol className="mt-4 space-y-3 text-base text-muted-foreground">
              {selectedStudy.solution.capabilities.map((cap, idx) => (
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
            <h3 className="font-display text-xl font-medium text-foreground">The outcome</h3>
            <div className="mt-3 space-y-4 text-base leading-relaxed text-muted-foreground">
              {selectedStudy.outcome.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
            <div className="mt-6 rounded-lg border border-border bg-background p-4">
              <p className="text-base text-foreground">
                <strong className="font-semibold">The key takeaway:</strong> {selectedStudy.outcome.takeaway}
              </p>
            </div>
          </div>

          <div className="mt-8 border-t border-border pt-6">
            <div className="flex flex-wrap gap-2">
              {selectedStudy.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs text-muted-foreground"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-8 border-t border-border pt-8">
            <h3 className="font-display text-lg font-medium text-foreground">
              Referenced backlinks &amp; platform posts
            </h3>
            <div className="mt-4 flex flex-wrap gap-3">
              {selectedStudy.references.map((ref) => (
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

            {selectedStudy.linkedinEmbed ? (
              <div className="mt-6 overflow-x-auto">
                <iframe
                  src={selectedStudy.linkedinEmbed.src}
                  height={selectedStudy.linkedinEmbed.height}
                  width={selectedStudy.linkedinEmbed.width}
                  frameBorder="0"
                  allowFullScreen
                  title={selectedStudy.linkedinEmbed.title}
                  className="max-w-full rounded-lg border border-border bg-background"
                />
              </div>
            ) : null}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {studies.map((study, idx) => (
        <button
          key={study.slug}
          type="button"
          onClick={() => setSelectedSlug(study.slug)}
          className="group block w-full rounded-xl border border-border bg-card p-6 text-left shadow-sm transition-colors hover:border-foreground/30 hover:bg-muted/30 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <time dateTime={study.date} className="font-mono text-xs text-muted-foreground">
              {study.date}
            </time>
            <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
              Case Study #{idx + 1}
            </span>
          </div>

          <h2 className="mt-4 font-display text-xl font-medium text-foreground group-hover:text-primary sm:text-2xl">
            {study.title}
          </h2>
          <p className="mt-2 text-base text-muted-foreground">{study.summary}</p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {study.tags.slice(0, 4).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs text-muted-foreground"
                >
                  #{tag}
                </span>
              ))}
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
              <span>Read case study</span>
              <span aria-hidden="true">→</span>
            </span>
          </div>
        </button>
      ))}
    </div>
  );
}
