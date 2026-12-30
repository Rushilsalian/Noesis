'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, Lock, Play } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { GameButton } from './fx';

const THREAT = { Easy: 1, Medium: 2, Hard: 3 } as const;

/** Mission briefing: the company, its threats and the missions ahead. */
export function Intro({
  eyebrow,
  name,
  industry,
  summary,
  pains,
  facts,
  difficulty,
  missions,
  onStart,
  children,
}: {
  eyebrow: string;
  name: string;
  industry: string;
  summary: string;
  pains: readonly string[];
  facts: readonly { label: string; value: string }[];
  difficulty: 'Easy' | 'Medium' | 'Hard';
  missions: readonly { title: string; blind?: boolean }[];
  onStart: () => void;
  children?: ReactNode;
}) {
  return (
    <section className="pn-pop grid gap-5 lg:grid-cols-[1.25fr_1fr] lg:gap-6">
      <div className="pn-panel relative overflow-hidden p-4 sm:p-7">
        <span aria-hidden className="absolute right-3 top-6 hidden rotate-12 md:block rounded-md border-2 border-danger/50 px-3 py-1 font-mono text-small font-black uppercase tracking-[0.3em] text-danger/60">
          Classified
        </span>
        <p className="pn-label text-primary">{eyebrow} · Mission briefing</p>
        <h1 className="mt-2 text-[clamp(1.65rem,4.5vw,3.1rem)] font-black leading-tight tracking-tight">{name}</h1>
        <p className="font-mono text-small text-muted-foreground">{industry}</p>
        <p className="mt-3 max-w-2xl text-small sm:mt-4 sm:text-body">{summary}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-5">
          <span className="pn-label text-muted-foreground">Threat level</span>
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={cn('h-3 w-7 rounded-sm', n <= THREAT[difficulty] ? (difficulty === 'Hard' ? 'bg-danger' : difficulty === 'Medium' ? 'bg-warning' : 'bg-success') : 'bg-muted')}
            />
          ))}
          <span className="font-mono text-caption font-bold uppercase">{difficulty}</span>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:mt-6 sm:grid-cols-4 sm:gap-3">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0 rounded-xl border border-border/70 bg-background/50 p-2.5 sm:p-3">
              <dt className="pn-label text-muted-foreground">{f.label}</dt>
              <dd className="mt-1 break-words font-mono text-small font-bold sm:text-body">{f.value}</dd>
            </div>
          ))}
        </dl>
        <GameButton className="mt-6 w-full px-7 py-3.5 text-body sm:mt-8 sm:w-auto" onClick={onStart} autoFocus>
          <Play className="size-5 fill-current" aria-hidden /> Accept mission
        </GameButton>
      </div>

      <div className="flex flex-col gap-5 lg:gap-6">
        <div className="pn-panel pn-ring-danger p-4 sm:p-5">
          <p className="pn-label flex items-center gap-2 text-danger">
            <AlertTriangle className="size-4" aria-hidden /> Threats today
          </p>
          <ul className="mt-3 space-y-2.5">
            {pains.map((p) => (
              <li key={p} className="flex gap-2.5 text-small">
                <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-danger" />
                {p}
              </li>
            ))}
          </ul>
          {children}
        </div>
        <div className="pn-panel p-5">
          <p className="pn-label text-muted-foreground">Missions</p>
          <ol className="mt-3 space-y-2">
            {missions.map((m, i) => (
              <li key={m.title} className="flex items-center gap-3 rounded-lg bg-background/50 px-3 py-2 text-small">
                <span className="flex size-6 items-center justify-center rounded-md bg-muted font-mono text-caption font-bold">{i + 1}</span>
                <span className="flex-1">{m.title}</span>
                {m.blind ? (
                  <span className="pn-label rounded bg-danger/15 px-1.5 py-0.5 text-[9px] text-danger">Blind</span>
                ) : (
                  <Lock className="size-3.5 text-muted-foreground" aria-hidden />
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
