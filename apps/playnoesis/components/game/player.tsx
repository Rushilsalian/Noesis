'use client';

import { Star, Trophy } from 'lucide-react';
import { useProgress } from '../../lib/game/progress';
import { rankFor } from '../../lib/game/rank';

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
  const rank = rankFor(stars, levels * 3);
  return (
    <div className="pn-panel flex flex-wrap items-center gap-4 px-5 py-4">
      <div className="flex size-12 items-center justify-center rounded-xl bg-primary/20 pn-ring">
        <Trophy className="size-6 text-warning" aria-hidden />
      </div>
      <div className="flex-1">
        <p className="pn-label text-muted-foreground">Your rank</p>
        <p className="text-h3 font-bold">{rank}</p>
      </div>
      <dl className="grid grid-cols-3 gap-5 text-center">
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
