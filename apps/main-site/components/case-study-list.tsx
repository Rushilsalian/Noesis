'use client';

import { useState, useSyncExternalStore } from 'react';
import type { CaseStudy } from '../content/case-studies';

interface CaseStudyListProps {
  studies: CaseStudy[];
}

function LineageThumbnail() {
  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-background/80 p-3">
      <svg
        viewBox="0 0 320 140"
        role="img"
        aria-label="SQL Server cross-database dependency lineage preview"
        className="h-auto w-full"
      >
        <defs>
          <marker id="cs-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0.5 L7 4 L0 7.5 Z" style={{ fill: 'var(--chart-2)' }} />
          </marker>
          <marker id="cs-arrow-warn" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0 0.5 L7 4 L0 7.5 Z" style={{ fill: 'var(--destructive, #ef4444)' }} />
          </marker>
        </defs>

        {/* Source table */}
        <rect x="12" y="48" width="84" height="44" rx="6" className="fill-card stroke-border" strokeWidth="1" />
        <circle cx="24" cy="64" r="3.5" style={{ fill: 'var(--chart-1)' }} />
        <text x="32" y="67" className="fill-foreground font-mono text-[9px] font-medium">
          dbo.Orders
        </text>
        <text x="20" y="81" className="fill-muted-foreground font-mono text-[8px]">
          table
        </text>

        {/* Edge: reads */}
        <path
          d="M96 70 L122 70"
          fill="none"
          strokeWidth="1.5"
          style={{ stroke: 'var(--chart-2)' }}
          markerEnd="url(#cs-arrow)"
        />

        {/* Stored Procedure */}
        <rect x="124" y="48" width="90" height="44" rx="6" className="fill-card stroke-border" strokeWidth="1" />
        <circle cx="136" cy="64" r="3.5" style={{ fill: 'var(--chart-2)' }} />
        <text x="144" y="67" className="fill-foreground font-mono text-[9px] font-medium">
          usp_sync_ord
        </text>
        <text x="132" y="81" className="fill-muted-foreground font-mono text-[8px]">
          procedure
        </text>

        {/* Edge: cross-db reference (missing in prod) */}
        <path
          d="M214 70 L238 70"
          fill="none"
          strokeWidth="1.5"
          strokeDasharray="4 3"
          style={{ stroke: 'var(--destructive, #ef4444)' }}
          markerEnd="url(#cs-arrow-warn)"
        />

        {/* Missing Cross-DB Target */}
        <rect
          x="240"
          y="42"
          width="68"
          height="56"
          rx="6"
          className="fill-card"
          style={{ stroke: 'var(--destructive, #ef4444)' }}
          strokeWidth="1"
          strokeDasharray="3 2"
        />
        <circle cx="251" cy="58" r="3.5" style={{ fill: 'var(--destructive, #ef4444)' }} />
        <text x="258" y="61" className="fill-foreground font-mono text-[8px] font-medium">
          RefDB.dbo
        </text>
        <text x="248" y="75" className="fill-muted-foreground font-mono text-[7.5px]">
          UAT: present
        </text>
        <text x="248" y="87" style={{ fill: 'var(--destructive, #ef4444)' }} className="font-mono text-[7.5px] font-medium">
          PROD: missing
        </text>
      </svg>
    </div>
  );
}

/** Fired after this component rewrites `?id=` with history.replaceState, which emits no event of its own. */
const CASE_STUDY_URL_EVENT = 'noesis:case-study-url';

function subscribeToUrl(notify: () => void): () => void {
  window.addEventListener('popstate', notify);
  window.addEventListener(CASE_STUDY_URL_EVENT, notify);
  return () => {
    window.removeEventListener('popstate', notify);
    window.removeEventListener(CASE_STUDY_URL_EVENT, notify);
  };
}

function readStudyIdFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get('id');
}

function serverStudyId(): string | null {
  return null;
}

export function CaseStudyList({ studies }: CaseStudyListProps) {
  // The URL (`?id=`) is the source of truth for the open study, so shared links open it directly.
  const urlId = useSyncExternalStore(subscribeToUrl, readStudyIdFromUrl, serverStudyId);
  const selectedId = urlId && studies.some((s) => s.id === urlId) ? urlId : null;
  const [copied, setCopied] = useState(false);

  const selectStudy = (id: string | null) => {
    setCopied(false);
    const url = new URL(window.location.href);
    if (id) {
      url.searchParams.set('id', id);
    } else {
      url.searchParams.delete('id');
    }
    window.history.replaceState({}, '', url.toString());
    window.dispatchEvent(new Event(CASE_STUDY_URL_EVENT));
  };

  const copyShareLink = async (id: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('id', id);
    await navigator.clipboard.writeText(url.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selectedStudy = studies.find((s) => s.id === selectedId) ?? null;

  if (selectedStudy) {
    const index = studies.findIndex((s) => s.id === selectedStudy.id);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => selectStudy(null)}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <span aria-hidden="true">←</span>
            <span>All case studies</span>
          </button>

          <button
            type="button"
            onClick={() => copyShareLink(selectedStudy.id)}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <span>{copied ? 'Link copied!' : 'Copy share link'}</span>
          </button>
        </div>

        <article
          id={selectedStudy.id}
          className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-10"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <time dateTime={selectedStudy.date} className="font-mono text-xs text-muted-foreground">
              {selectedStudy.date}
            </time>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
                ID: {selectedStudy.id}
              </span>
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
                Case Study #{index + 1}
              </span>
            </div>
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
          key={study.id}
          type="button"
          onClick={() => selectStudy(study.id)}
          className="group block w-full rounded-xl border border-border bg-card p-6 text-left shadow-sm transition-colors hover:border-foreground/30 hover:bg-muted/30 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <time dateTime={study.date} className="font-mono text-xs text-muted-foreground">
              {study.date}
            </time>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
                {study.id}
              </span>
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
                Case Study #{idx + 1}
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-6 md:grid-cols-[1fr_280px] md:items-center">
            <div>
              <h2 className="font-display text-xl font-medium text-foreground group-hover:text-primary sm:text-2xl">
                {study.title}
              </h2>
              <p className="mt-2 text-base text-muted-foreground">{study.summary}</p>
            </div>
            <LineageThumbnail />
          </div>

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
