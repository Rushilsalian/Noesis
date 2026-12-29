'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { SourceRef } from '../../lib/assistant/schemas';

export function hrefFor(source: Pick<SourceRef, 'url' | 'anchor'>): string {
  return source.anchor ? `${source.url}#${source.anchor}` : source.url;
}

export function LabBadge() {
  return (
    <span className="inline-flex w-fit items-center rounded-full border border-highlight/50 px-2 py-0.5 font-mono text-caption font-medium text-highlight">
      Noesis Lab — not for production
    </span>
  );
}

/** One answer: site text, an optional Lab badge and a same-tab link to where the text lives. */
export function AnswerCard({
  heading,
  text,
  source,
  lab,
  onNavigate,
  children,
}: {
  heading?: string | undefined;
  text: string;
  source: SourceRef;
  lab: boolean;
  onNavigate: () => void;
  children?: ReactNode;
}) {
  return (
    <article className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3.5 text-sm">
      {lab ? <LabBadge /> : null}
      {heading ? <h3 className="font-semibold text-foreground">{heading}</h3> : null}
      <p className="text-pretty text-muted-foreground">{text}</p>
      {/* Spec §7: every Atlas answer says access is invite-only. */}
      {source.url.startsWith('/products/atlas') && !/invit/i.test(text) ? (
        <p className="text-pretty text-muted-foreground">Atlas is invite-only.</p>
      ) : null}
      {children}
      <Link
        href={hrefFor(source)}
        onClick={onNavigate}
        className="inline-flex min-h-6 w-fit max-w-full items-center rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        <span className="truncate">Source: {source.title}</span>
      </Link>
    </article>
  );
}
