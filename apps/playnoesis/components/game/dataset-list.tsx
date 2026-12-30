'use client';

import Link from 'next/link';
import { Check, ChevronsRight, Lock, Skull } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { progressKey, useProgress, useProgressReady, type Mode } from '../../lib/game/progress';
import { isUnlocked } from '../../lib/game/unlock';
import { Stars } from './stars';

export interface DatasetCardData {
  readonly slug: string;
  readonly name: string;
  readonly industry: string;
  readonly difficulty: 'Easy' | 'Medium' | 'Hard';
  readonly summary: string;
  /** What the level is made of, such as "3 rounds". */
  readonly length: string;
  readonly facts: readonly string[];
}

const THREAT = { Easy: 1, Medium: 2, Hard: 3 } as const;
const THREAT_CLASS = { Easy: 'bg-success', Medium: 'bg-warning', Hard: 'bg-danger' } as const;
const THREAT_TEXT = { Easy: 'text-success', Medium: 'text-warning', Hard: 'text-danger' } as const;

/** Campaign path: levels in order, the next uncleared one outlined. */
export function DatasetList({ mode, datasets }: { mode: Mode; datasets: readonly DatasetCardData[] }) {
  const progress = useProgress();
  const ready = useProgressReady();
  const slugs = datasets.map((d) => d.slug);
  const nextIndex = datasets.findIndex((d) => !progress[progressKey(mode, d.slug)]);
  return (
    <ol className="relative flex flex-col gap-6 pt-2">
      <span aria-hidden className="absolute bottom-10 left-[23px] top-12 sm:left-[31px] w-0.5 bg-border" />
      {datasets.map((d, i) => {
        const p = progress[progressKey(mode, d.slug)];
        const isNext = i === nextIndex;
        const locked = ready && !isUnlocked(progress, mode, slugs, d.slug);
        const card = cn(
          'pn-panel group flex flex-1 min-w-0 flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center',
          !locked && 'transition-transform hover:-translate-y-0.5 hover:border-primary focus-visible:outline-2 focus-visible:outline-ring',
          isNext && 'border-primary',
        );
        const body = (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="pn-label text-muted-foreground">Level {i + 1}</span>
                <span className={cn('pn-label inline-flex items-center gap-1.5', THREAT_TEXT[d.difficulty])}>
                  <Skull className="size-3.5" aria-hidden /> Threat
                  <span className="inline-flex gap-0.5">
                    {[1, 2, 3].map((n) => (
                      <span key={n} className={cn('h-2.5 w-1.5 rounded-sm', n <= THREAT[d.difficulty] ? THREAT_CLASS[d.difficulty] : 'bg-muted')} />
                    ))}
                  </span>
                  {d.difficulty}
                </span>
              </div>
              <h2 className="mt-1 text-h2 font-bold">{d.name}</h2>
              <p className="text-small text-muted-foreground">{d.industry}</p>
              <p className="mt-2 max-w-2xl text-small">{d.summary}</p>
              <p className="mt-3 flex flex-wrap gap-1.5">
                {d.facts.map((f) => (
                  <span key={f} className="rounded-md bg-muted px-2 py-0.5 font-mono text-caption text-muted-foreground">
                    {f}
                  </span>
                ))}
              </p>
            </div>
            <div className="flex shrink-0 flex-row items-center justify-between gap-4 border-t border-border/50 pt-3 md:w-44 md:flex-col md:items-end md:border-t-0 md:pt-0">
              <div className="text-left md:text-right">
                <Stars count={p?.stars ?? 0} className="[&_svg]:size-5" />
                <p className="mt-1 font-mono text-caption text-muted-foreground">
                  {p ? `Best ${p.best} XP` : d.length}
                </p>
              </div>
              {locked ? (
                <span className="inline-flex items-center gap-2 py-2 text-small text-muted-foreground">
                  <Lock className="size-4" aria-hidden /> Clear level {i} first
                </span>
              ) : (
                <span className="pn-btn px-4 py-2 text-caption">
                  {p ? 'Replay' : 'Play'} <ChevronsRight className="size-4" aria-hidden />
                </span>
              )}
            </div>
          </>
        );
        return (
          <li key={d.slug} className="relative flex gap-3 sm:gap-5">
            <div
              className={cn(
                'relative z-10 flex size-12 shrink-0 items-center justify-center rounded-2xl border-2 font-mono text-h2 font-black sm:size-16',
                p ? 'border-success bg-[color-mix(in_oklab,var(--success)_20%,var(--card))] text-success' : isNext ? 'pn-ring border-primary bg-[color-mix(in_oklab,var(--primary)_25%,var(--card))] text-foreground' : 'border-border bg-card text-muted-foreground',
              )}
            >
              {p ? <Check className="size-7" aria-hidden /> : i + 1}
              {isNext ? (
                <span className="pn-label pn-bob absolute -top-7 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-[9px] text-primary-foreground">
                  Next
                </span>
              ) : null}
            </div>
            {locked ? (
              <div className={card}>{body}</div>
            ) : (
              <Link href={`/${mode}/${d.slug}`} className={card}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
