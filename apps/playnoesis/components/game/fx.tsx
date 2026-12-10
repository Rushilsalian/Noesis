'use client';
import type React from 'react';

import { useEffect, useState } from 'react';
import { Flame, Heart, Sparkles } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';

const CONFETTI = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-5', 'bg-success', 'bg-warning'];

/** A one-shot confetti burst. Re-mount (change `key`) to fire again. */
export function Confetti({ pieces = 28 }: { pieces?: number }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-visible">
      {Array.from({ length: pieces }, (_, i) => {
        const angle = (i / pieces) * Math.PI * 2 + (i % 3) * 0.3;
        const dist = 120 + ((i * 37) % 110);
        return (
          <span
            key={i}
            className={cn('pn-confetti', CONFETTI[i % CONFETTI.length])}
            style={
              {
                '--dx': `${Math.cos(angle) * dist}px`,
                '--dy': `${Math.sin(angle) * dist - 40}px`,
                '--rot': `${(i * 97) % 720}deg`,
                animationDelay: `${(i % 5) * 25}ms`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </span>
  );
}

export function FloatingPoints({ points }: { points: number }) {
  return (
    <span aria-hidden className="pn-float-up pointer-events-none absolute left-1/2 top-0 z-20 font-mono text-h2 font-bold text-success pn-glow-text">
      +{points} XP
    </span>
  );
}

export function Hearts({ lives, max = 3 }: { lives: number; max?: number }) {
  return (
    <span className="inline-flex items-center gap-1" role="img" aria-label={`${lives} of ${max} lives left`}>
      {Array.from({ length: max }, (_, i) => (
        <Heart
          key={i}
          aria-hidden
          className={cn('size-5 transition-all', i < lives ? 'fill-danger text-danger' : 'scale-75 text-border')}
        />
      ))}
    </span>
  );
}

export function Streak({ count }: { count: number }) {
  if (count < 2) return null;
  return (
    <span className="pn-pop inline-flex items-center gap-1 rounded-full border border-warning/50 bg-warning/15 px-2.5 py-0.5 font-mono text-caption font-bold text-warning">
      <Flame className="size-3.5 fill-warning" aria-hidden /> {count} streak
    </span>
  );
}

/** Animated number that counts up to `value`. */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const from = shown;
    if (from === value) return;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      setShown(Math.round(from + (value - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animate from the last shown value
  }, [value]);
  return <span className={cn('tabular-nums', className)}>{shown}</span>;
}

export function XpChip({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-primary/15 px-3 py-1 font-mono text-small font-bold text-foreground">
      <Sparkles className="size-4 text-primary" aria-hidden />
      <CountUp value={value} /> XP
    </span>
  );
}

export function MissionPips({ total, index, results }: { total: number; index: number; results: readonly { perfect?: boolean; points: number }[] }) {
  return (
    <span className="flex items-center gap-1.5" aria-label={`Mission ${index + 1} of ${total}`} role="img">
      {Array.from({ length: total }, (_, i) => {
        const r = results[i];
        return (
          <span
            key={i}
            className={cn(
              'h-2 rounded-full transition-all',
              i === index ? 'pn-pulse w-6 bg-primary' : 'w-2',
              r ? (r.points === 0 ? 'bg-danger' : r.perfect ? 'bg-success' : 'bg-warning') : i !== index && 'bg-muted',
            )}
          />
        );
      })}
    </span>
  );
}

export function GameButton({
  variant = 'primary',
  className,
  ...props
}: React.ComponentProps<'button'> & { variant?: 'primary' | 'success' | 'ghost' }) {
  return (
    <button
      type="button"
      {...props}
      className={cn('pn-btn', variant === 'success' && 'pn-btn-success', variant === 'ghost' && 'pn-btn-ghost', className)}
    />
  );
}
