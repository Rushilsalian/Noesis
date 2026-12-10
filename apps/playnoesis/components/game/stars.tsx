'use client';

import { Star } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { progressKey, useProgress, type Mode } from '../../lib/game/progress';

export function Stars({ count, className }: { count: number; className?: string }) {
  return (
    <span className={cn('inline-flex gap-0.5', className)} aria-label={`${count} of 3 stars`} role="img">
      {[0, 1, 2].map((i) => (
        <Star key={i} className={cn('size-4', i < count ? 'fill-warning text-warning' : 'text-border')} aria-hidden />
      ))}
    </span>
  );
}

/** Best result for a dataset, from this browser's saved progress. */
export function DatasetProgressBadge({ mode, slug }: { mode: Mode; slug: string }) {
  const progress = useProgress()[progressKey(mode, slug)];
  if (!progress) return <span className="text-caption text-muted-foreground">Not played yet</span>;
  return (
    <span className="inline-flex items-center gap-2 text-caption text-muted-foreground">
      <Stars count={progress.stars} />
      Best {progress.best}/{progress.max}
    </span>
  );
}

export function ModeProgress({ mode, slugs }: { mode: Mode; slugs: readonly string[] }) {
  const all = useProgress();
  const done = slugs.filter((s) => all[progressKey(mode, s)]).length;
  const stars = slugs.reduce((sum, s) => sum + (all[progressKey(mode, s)]?.stars ?? 0), 0);
  return (
    <span>
      {done}/{slugs.length} cleared · {stars}/{slugs.length * 3} ★
    </span>
  );
}
