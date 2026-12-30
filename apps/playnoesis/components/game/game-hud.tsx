'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Check, Lock, LogOut, Search, ShieldCheck, Star, Trophy } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { NoesisMark } from '@noesis/ui/brand/noesis-mark';
import type { Level } from '../../lib/game/levels';
import { progressKey, useProgress, useProgressReady, type Mode } from '../../lib/game/progress';
import { rankProgress } from '../../lib/game/rank';
import { isUnlocked } from '../../lib/game/unlock';
import { CountUp } from './fx';
import { usePlayerStats } from './player';
import { ThemeSwitch } from './theme-switch';

const MODES = [
  { mode: 'lineage', name: 'Lineage Detective', Icon: Search },
  { mode: 'embed', name: 'Embed Architect', Icon: ShieldCheck },
] as const;

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const PIECE = 'pn-hud pointer-events-auto flex h-12 sm:h-14 items-center';

/** Heads-up display: exit, level track, mode switch and player status. It floats over the stage; on
 * small screens it scrolls away so the board keeps the room. */
export function GameHud({ levels }: { levels: Readonly<Record<Mode, readonly Level[]>> }) {
  const [, first, slug] = usePathname().split('/');
  const mode = MODES.find((m) => m.mode === first)?.mode;
  const progress = useProgress();
  const ready = useProgressReady();
  const track = mode ? levels[mode] : [];
  const slugs = track.map((l) => l.slug);

  return (
    <header className="pointer-events-none z-40 px-3 pt-3 lg:sticky lg:top-0 sm:px-6">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 sm:gap-2">
        {mode ? (
          <Link
            href={slug ? `/${mode}` : '/'}
            aria-label={slug ? 'Exit to the level map' : 'Exit to the title screen'}
            className={cn(PIECE, FOCUS, 'shrink-0 gap-2 px-2.5 sm:px-4 font-mono text-caption font-bold uppercase tracking-wider hover:border-primary')}
          >
            <LogOut className="size-4 sm:size-5 rotate-180 text-primary" aria-hidden />
            <span className="hidden sm:inline">{slug ? 'Map' : 'Title'}</span>
          </Link>
        ) : (
          <Link href="/" aria-label="PlayNoesis title screen" className={cn(PIECE, FOCUS, 'shrink-0 gap-2.5 px-3')}>
            <NoesisMark className="size-7 sm:size-8" />
            <span className="hidden font-mono text-caption font-black tracking-widest sm:inline">PLAYNOESIS</span>
          </Link>
        )}

        {mode ? (
          <nav aria-label="Level track" className={cn(PIECE, 'min-w-0 overflow-x-auto no-scrollbar px-1.5 sm:px-3', !slug && 'hidden sm:flex')}>
            <ol className="flex items-center">
              {track.map((l, i) => {
                const cleared = Boolean(progress[progressKey(mode, l.slug)]);
                const open = ready && isUnlocked(progress, mode, slugs, l.slug);
                const here = l.slug === slug;
                const box = cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 font-mono text-caption font-black sm:h-9 sm:w-9 sm:text-small',
                  cleared ? 'border-success bg-success/20 text-success' : open ? 'border-primary bg-primary/20' : 'border-border bg-background text-muted-foreground',
                  here && 'pn-ring',
                );
                const icon = cleared && !here ? <Check className="size-3.5 sm:size-4" aria-hidden /> : open || here ? i + 1 : <Lock className="size-3 sm:size-3.5" aria-hidden />;
                const label = `Level ${i + 1}, ${l.name}${cleared ? ', cleared' : open ? '' : ', locked'}`;
                return (
                  <li key={l.slug} className="flex shrink-0 items-center">
                    {i > 0 ? <span aria-hidden className={cn('h-0.5 w-1.5 sm:w-4', open ? 'bg-primary' : 'bg-border')} /> : null}
                    {open ? (
                      <Link href={`/${mode}/${l.slug}`} aria-label={label} title={l.name} aria-current={here ? 'page' : undefined} className={cn(box, FOCUS, 'hover:brightness-125')}>
                        {icon}
                      </Link>
                    ) : (
                      <span role="img" aria-label={label} title={l.name} className={box}>
                        {icon}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        ) : null}

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <nav aria-label="Game modes" className={cn(PIECE, 'gap-1 px-1.5', mode ? 'hidden md:flex' : 'max-[359px]:hidden')}>
            {MODES.map(({ mode: m, name, Icon }) => (
              <Link
                key={m}
                href={`/${m}`}
                aria-label={name}
                title={name}
                aria-current={m === mode ? 'true' : undefined}
                className={cn(
                  'flex h-9 items-center gap-1.5 rounded-lg border-2 px-2.5 sm:h-10',
                  FOCUS,
                  m === mode ? 'border-primary bg-primary/25 text-foreground' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                )}
              >
                <Icon className="size-4 sm:size-5" aria-hidden />
                <span className="hidden font-mono text-caption font-bold uppercase lg:inline">{m}</span>
              </Link>
            ))}
          </nav>
          <ThemeSwitch className={cn(PIECE, FOCUS, 'w-11 sm:w-12 justify-center text-muted-foreground hover:border-primary hover:text-foreground')} />
          <PlayerStatus compact={Boolean(slug)} maxStars={(levels.lineage.length + levels.embed.length) * 3} />
        </div>
      </div>
    </header>
  );
}

function PlayerStatus({ maxStars, compact, className }: { maxStars: number; compact?: boolean; className?: string | undefined }) {
  const { xp, stars } = usePlayerStats();
  const { name, next, share } = rankProgress(stars, maxStars);
  return (
    <div className={cn(PIECE, 'gap-2 sm:gap-3 px-2.5 sm:px-3', compact && 'max-[374px]:hidden', className)}>
      <Trophy className="hidden size-6 text-warning sm:block" aria-hidden />
      <div className="sm:w-44">
        <p className="flex items-baseline justify-between gap-2 sm:gap-3">
          <span className="hidden truncate text-small font-bold sm:inline">{name}</span>
          <span className="font-mono text-caption sm:text-small font-bold">
            <CountUp value={xp} /> XP
          </span>
          <span className="inline-flex items-center gap-0.5 font-mono text-caption tabular-nums text-muted-foreground sm:hidden">
            {stars}
            <Star className="size-3 fill-warning text-warning" role="img" aria-label="stars" />
          </span>
        </p>
        <div className="mt-1 hidden items-center gap-2 sm:flex">
          <div
            role="progressbar"
            aria-label={next ? `${next.stars} more stars to ${next.name}` : 'Highest rank reached'}
            aria-valuenow={Math.round(share * 100)}
            className="h-2 min-w-8 flex-1 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-warning transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${share * 100}%` }} />
          </div>
          <span className="inline-flex items-center gap-0.5 font-mono text-caption tabular-nums text-muted-foreground">
            {stars}
            <Star className="size-3 fill-warning text-warning" role="img" aria-label="stars" />
          </span>
        </div>
      </div>
    </div>
  );
}
