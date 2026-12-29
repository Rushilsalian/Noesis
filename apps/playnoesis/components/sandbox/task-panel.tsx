'use client';

import { useState } from 'react';
import { TerminalSquare } from 'lucide-react';
import { INITIAL_RUN, runScore } from '../../lib/sandbox/engine';
import type { Step } from '../../lib/sandbox/types';
import type { RoundResult } from '../game/debrief';
import { StepBoard } from './step-board';

/** A short hands-on task inside a company level. */
export function TaskPanel({
  title,
  intro,
  steps,
  max,
  action,
  onDone,
}: {
  title: string;
  intro: string;
  steps: readonly Step[];
  max: number;
  action: string;
  onDone: (result: RoundResult) => void;
}) {
  const [state, setState] = useState(INITIAL_RUN);
  const finish = () => {
    const slips = state.mistakes + state.hinted.length;
    onDone({
      title,
      points: runScore(state, max),
      perfect: slips === 0,
      note: slips === 0 ? 'No mistakes, no hints' : `${state.mistakes} wrong · ${state.hinted.length} hints`,
    });
  };
  return (
    <section className="flex flex-col gap-4">
      <div className="pn-panel p-5">
        <p className="pn-label flex items-center gap-2 text-primary">
          <TerminalSquare className="size-4" aria-hidden /> Task · up to {max} XP
        </p>
        <h1 className="mt-1 text-h1 font-black tracking-tight">{title}</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">{intro}</p>
      </div>
      <StepBoard steps={steps} state={state} onState={setState} style="terminal" action={action} onDone={finish} />
    </section>
  );
}
