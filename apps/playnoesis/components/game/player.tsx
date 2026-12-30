'use client';

import { Star, Trophy } from 'lucide-react';
import { useProgress } from '../../lib/game/progress';
import { rankProgress } from '../../lib/game/rank';

export function usePlayerStats() {
  const all = useProgress();
  const entries = Object.values(all);
  return {
    xp: entries.reduce((s, p) => s + p.best, 0),
    stars: entries.reduce((s, p) => s + p.stars, 0),
    cleared: entries.length,
  };
}

/** Player card for the title screen. */
export function PlayerCard({ levels }: { levels: number }) {
  const { xp, stars, cleared } = usePlayerStats();
  const maxStars = levels * 3;
  const { name, next, share } = rankProgress(stars, maxStars);
  return (
    <div className="pn-panel flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
      <div className="flex flex-1 items-center gap-3.5">
        <div className="pn-ring flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/20">
          <Trophy className="size-6 text-warning" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="pn-label text-muted-foreground">Your rank</p>
            {next ? <p className="font-mono text-caption text-muted-foreground">{next.stars}★ to {next.name}</p> : null}
          </div>
          <p className="truncate text-h3 font-bold">{name}</p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-warning transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(4, share * 100)}%` }} />
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-3 border-t border-border/60 pt-3 text-center sm:gap-6 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
        <div>
          <dt className="pn-label text-muted-foreground">XP</dt>
          <dd className="font-mono text-h3 font-bold tabular-nums">{xp}</dd>
        </div>
        <div>
          <dt className="pn-label text-muted-foreground">Stars</dt>
          <dd className="flex items-center justify-center gap-1 font-mono text-h3 font-bold tabular-nums">
            {stars}
            <Star className="size-4 fill-warning text-warning" aria-hidden />
          </dd>
        </div>
        <div>
          <dt className="pn-label text-muted-foreground">Levels</dt>
          <dd className="font-mono text-h3 font-bold tabular-nums">
            {cleared}/{levels}
          </dd>
        </div>
      </dl>
    </div>
  );
}
