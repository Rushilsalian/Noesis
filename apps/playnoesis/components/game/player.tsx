'use client';

import { Star, Trophy } from 'lucide-react';
import { useProgress } from '../../lib/game/progress';
import { XpChip } from './fx';

export function usePlayerStats() {
  const all = useProgress();
  const entries = Object.values(all);
  return {
    xp: entries.reduce((s, p) => s + p.best, 0),
    stars: entries.reduce((s, p) => s + p.stars, 0),
    cleared: entries.length,
  };
}

export function PlayerXp() {
  const { xp } = usePlayerStats();
  return <XpChip value={xp} />;
}

/** Player card for the title screen. */
export function PlayerCard({ levels }: { levels: number }) {
  const { xp, stars, cleared } = usePlayerStats();
  const rank = rankFor(stars, levels * 3);
  return (
    <div className="pn-panel flex items-center gap-4 px-5 py-4">
      <div className="flex size-12 items-center justify-center rounded-xl bg-primary/20 pn-glow">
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

export function rankFor(stars: number, maxStars: number): string {
  const r = maxStars ? stars / maxStars : 0;
  if (r >= 0.9) return 'Clarity Legend';
  if (r >= 0.6) return 'Principal Detective';
  if (r >= 0.3) return 'Data Detective';
  if (stars > 0) return 'Analyst';
  return 'Rookie';
}
