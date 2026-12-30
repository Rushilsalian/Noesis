'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ExternalLink, Rocket, RotateCcw, Star } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { Confetti, CountUp, GameButton } from './fx';
import { rankFor } from '../../lib/game/rank';

export interface RoundResult {
  readonly title: string;
  readonly points: number;
  readonly note?: string;
  readonly perfect?: boolean;
}

/** Consecutive perfect missions at the end of the run. */
export function trailingStreak(results: readonly { perfect?: boolean }[]): number {
  let n = 0;
  for (let i = results.length - 1; i >= 0 && results[i]?.perfect; i--) n++;
  return n;
}

export function Debrief({
  next,
  score,
  max,
  stars,
  results,
  missingSummary,
  execute,
  links,
  onReplay,
}: {
  next: { readonly href: string; readonly label: string };
  score: number;
  max: number;
  stars: number;
  results: readonly RoundResult[];
  missingSummary: ReactNode;
  execute: ReactNode;
  links: readonly { label: string; href: string; primary?: boolean }[];
  onReplay: () => void;
}) {
  return (
    <section className="flex flex-col gap-6">
      <div className="pn-panel pn-ring pn-pop relative overflow-hidden px-6 py-10 text-center">
        {stars > 0 ? <Confetti pieces={40} /> : null}
        <p className="pn-label text-primary">Mission complete</p>
        <div className="mt-4 flex items-end justify-center gap-3" role="img" aria-label={`${stars} of 3 stars`}>
          {[0, 1, 2].map((i) => (
            <Star
              key={i}
              aria-hidden
              style={{ animationDelay: `${200 + i * 250}ms` }}
              className={cn(
                'pn-star-in',
                i === 1 ? 'size-20' : 'size-14',
                i < stars ? 'fill-warning text-warning' : 'text-border',
              )}
            />
          ))}
        </div>
        <h1 className="mt-4 text-[clamp(2rem,5vw,3.5rem)] font-black uppercase tracking-tight">
          {rankFor(stars, 3)}
        </h1>
        <p className="mt-2 font-mono text-h3 font-bold">
          <CountUp value={score} /> <span className="text-muted-foreground">/ {max} XP</span>
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <div className="pn-panel p-5">
            <p className="pn-label text-muted-foreground">Mission log</p>
            <ol className="mt-3 space-y-1.5">
              {results.map((r, i) => (
                <li key={r.title} className="flex items-center gap-3 rounded-lg bg-background/50 px-3 py-2 text-small">
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center rounded-md font-mono text-caption font-bold',
                      r.points === 0 ? 'bg-danger/20 text-danger' : r.perfect ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning',
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="flex-1">
                    {r.title}
                    {r.note ? <span className="block text-caption text-muted-foreground">{r.note}</span> : null}
                  </span>
                  <span className="font-mono font-bold tabular-nums">+{r.points}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="pn-panel pn-ring-danger p-5 text-small">{missingSummary}</div>
        </div>
        <div className="pn-panel border-success/50 p-5">
          <p className="pn-label flex items-center gap-2 text-success">
            <Rocket className="size-4" aria-hidden /> Power-up unlocked · execute for real
          </p>
          <p className="mt-1 text-small text-muted-foreground">Same moves, your own database. Copy, paste, run.</p>
          <div className="mt-4 flex flex-col gap-4">{execute}</div>
          <div className="mt-6 flex flex-wrap gap-3">
            {links.map((l) => (
              <a key={l.href} href={l.href} className={cn('pn-btn', l.primary ? 'pn-btn-success' : 'pn-btn-ghost')}>
                {l.label} <ExternalLink className="size-4" aria-hidden />
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <GameButton onClick={onReplay} className="w-full sm:w-auto">
          <RotateCcw className="size-4" aria-hidden /> Play again
        </GameButton>
        <Link href={next.href} className="pn-btn pn-btn-ghost w-full sm:w-auto">
          {next.label}
        </Link>
        <Link href="/" className="pn-btn pn-btn-ghost w-full sm:w-auto">
          Switch mode
        </Link>
      </div>
    </section>
  );
}
