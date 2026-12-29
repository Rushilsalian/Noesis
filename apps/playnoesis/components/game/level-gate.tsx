'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import type { Level } from '../../lib/game/levels';
import { useProgress, useProgressReady, type Mode } from '../../lib/game/progress';
import { isUnlocked, nextOpenLevel } from '../../lib/game/unlock';

/** Shows a level only when it is open. Progress is local, so this guides players; it protects nothing. */
export function LevelGate({ mode, slug, levels, children }: { mode: Mode; slug: string; levels: readonly Level[]; children: ReactNode }) {
  const progress = useProgress();
  const ready = useProgressReady();
  if (!ready) return <div aria-busy="true" className="min-h-[32rem]" />;
  const slugs = levels.map((l) => l.slug);
  if (isUnlocked(progress, mode, slugs, slug)) return children;
  const open = nextOpenLevel(progress, mode, slugs);
  const at = slugs.indexOf(open);
  return (
    <section className="pn-panel mx-auto max-w-xl p-8 text-center">
      <Lock className="mx-auto size-10 text-muted-foreground" aria-hidden />
      <h1 className="mt-4 text-h1 font-black tracking-tight">{levels[slugs.indexOf(slug)]?.name} is locked</h1>
      <p className="mt-2 text-muted-foreground">Levels open in order. Your next one is level {at + 1}, {levels[at]?.name}.</p>
      <Link href={`/${mode}/${open}`} className="pn-btn mt-6">
        Play level {at + 1}
      </Link>
    </section>
  );
}
