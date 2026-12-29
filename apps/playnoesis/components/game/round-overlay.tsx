'use client';

import type { ReactNode } from 'react';
import { ChevronsRight, ShieldAlert, Trophy } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { Confetti, GameButton } from './fx';

/** Full-board overlay between rounds and waves. */
export function RoundOverlay({
  tone,
  kicker,
  title,
  stats,
  intel,
  action,
  onAction,
  secondary,
  children,
}: {
  tone: 'win' | 'lose' | 'info';
  kicker: string;
  title: string;
  stats?: readonly { label: string; value: string }[];
  intel?: string;
  action: string;
  onAction: () => void;
  secondary?: { readonly label: string; readonly onClick: () => void } | undefined;
  children?: ReactNode;
}) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'pn-panel pn-pop relative w-full max-w-lg p-6 text-center',
          tone === 'win' ? 'pn-glow-success' : tone === 'lose' ? 'pn-glow-danger' : 'pn-glow',
        )}
      >
        {tone === 'win' ? <Confetti pieces={34} /> : null}
        <div className="flex justify-center">
          {tone === 'lose' ? (
            <ShieldAlert className="size-12 text-danger" aria-hidden />
          ) : (
            <Trophy className="pn-bob size-12 text-warning" aria-hidden />
          )}
        </div>
        <p className={cn('pn-label mt-3', tone === 'lose' ? 'text-danger' : tone === 'win' ? 'text-success' : 'text-primary')}>{kicker}</p>
        <h2 className="mt-1 text-h1 font-black tracking-tight">{title}</h2>
        {stats?.length ? (
          <dl className="mt-4 flex justify-center gap-6">
            {stats.map((s) => (
              <div key={s.label}>
                <dt className="pn-label text-muted-foreground">{s.label}</dt>
                <dd className="font-mono text-h2 font-bold tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {children}
        {intel ? (
          <div className="mt-4 rounded-lg border border-primary/40 bg-primary/10 p-3 text-left">
            <p className="pn-label text-primary">Intel unlocked</p>
            <p className="mt-1 text-small">{intel}</p>
          </div>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <GameButton variant={tone === 'lose' ? 'primary' : 'success'} onClick={onAction} autoFocus>
            {action} <ChevronsRight className="size-4" aria-hidden />
          </GameButton>
          {secondary ? (
            <GameButton variant="ghost" onClick={secondary.onClick}>
              {secondary.label}
            </GameButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}
