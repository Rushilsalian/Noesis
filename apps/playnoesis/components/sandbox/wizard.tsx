'use client';

import { optionsFor } from '../../lib/sandbox/engine';
import type { Step } from '../../lib/sandbox/types';
import { Lines, Options, Snippet, SURFACE_NAME } from './parts';

/** The same steps as the terminal, answered by picking. */
export function Wizard({ steps, index, onSubmit }: { steps: readonly Step[]; index: number; onSubmit: (text: string) => void }) {
  const step = steps[index];
  const last = steps[index - 1];
  return (
    <div className="pn-panel flex flex-col gap-4 p-5">
      {last ? (
        <div className="rounded-lg border border-border/70 bg-background/70 p-3 font-mono text-caption leading-relaxed">
          <p className="pn-label mb-1 text-muted-foreground">Result</p>
          <Lines lines={last.output} />
        </div>
      ) : null}
      {step ? (
        <>
          <Snippet step={step} />
          <p className="pn-label text-muted-foreground">{SURFACE_NAME[step.surface]} · choose one</p>
          <Options key={step.id} options={optionsFor(step)} onPick={onSubmit} />
        </>
      ) : null}
    </div>
  );
}
