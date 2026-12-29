'use client';

import { useEffect, useRef } from 'react';
import { chipsFor, optionsFor } from '../../lib/sandbox/engine';
import type { Step } from '../../lib/sandbox/types';
import { Lines, Options, PROMPT, Snippet, SURFACE_NAME } from './parts';
import { Prompt } from './prompt';

export function WindowBar({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-1.5 border-b border-border/70 px-4 py-2.5">
      <span aria-hidden className="size-2.5 rounded-full bg-danger/70" />
      <span aria-hidden className="size-2.5 rounded-full bg-warning/70" />
      <span aria-hidden className="size-2.5 rounded-full bg-success/70" />
      <span className="ml-2 font-mono text-caption text-muted-foreground">{title}</span>
    </div>
  );
}

/** A simulated terminal. The log shows each step's own answer, never what the player typed for a password. */
export function Terminal({ steps, index, onSubmit }: { steps: readonly Step[]; index: number; onSubmit: (text: string) => void }) {
  const step = steps[index];
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [index]);
  return (
    <div className="pn-panel overflow-hidden">
      <WindowBar title={step ? `${SURFACE_NAME[step.surface]} · simulated` : 'Finished'} />
      {index > 0 ? (
        <div ref={log} tabIndex={0} role="log" aria-label="Terminal output" className="max-h-72 space-y-3 overflow-y-auto px-4 py-3 font-mono text-caption leading-relaxed focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
          {steps.slice(0, index).map((s) => (
            <div key={s.id}>
              <p className="whitespace-pre-wrap break-words">
                <span className="text-primary">{PROMPT[s.surface]}</span> {s.answer}
              </p>
              <Lines lines={s.output} />
            </div>
          ))}
        </div>
      ) : null}
      {step?.snippet ? (
        <div className="border-t border-border/70 px-4 py-3">
          <Snippet step={step} />
        </div>
      ) : null}
      {!step ? null : step.accept ? (
        <Prompt
          label={step.field ?? 'Command'}
          prompt={step.field ? `${step.field}:` : PROMPT[step.surface]}
          chips={chipsFor(step)}
          autoFocus={index > 0}
          onSubmit={(text) => {
            onSubmit(text);
            return false;
          }}
          key={step.id}
        />
      ) : (
        <div className="border-t border-border/70 px-4 py-3">
          <Options key={step.id} options={optionsFor(step)} onPick={onSubmit} />
        </div>
      )}
    </div>
  );
}
