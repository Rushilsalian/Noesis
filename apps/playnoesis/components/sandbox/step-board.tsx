'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Check, ChevronsRight, ExternalLink, Lightbulb } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import { submit, takeHint, type RunState } from '../../lib/sandbox/engine';
import type { Step } from '../../lib/sandbox/types';
import { GameButton } from '../game/fx';
import { Terminal } from './terminal';
import { Wizard } from './wizard';

export type BoardStyle = 'terminal' | 'wizard';

/** Goal, checklist and working area for a run of sandbox steps. The caller owns the state. */
export function StepBoard({
  steps,
  state,
  onState,
  style,
  finale,
  action,
  onDone,
}: {
  steps: readonly Step[];
  state: RunState;
  onState: (next: RunState) => void;
  style: BoardStyle;
  finale?: ReactNode;
  action: string;
  onDone: () => void;
}) {
  const step = steps[state.index];
  const last = steps[state.index - 1];
  const goal = useRef<HTMLHeadingElement>(null);
  const seen = useRef(state.index);
  useEffect(() => {
    if (seen.current === state.index) return;
    seen.current = state.index;
    // The terminal keeps focus in its prompt; everywhere else the picked button is gone, so move to the goal.
    if (!document.activeElement || document.activeElement === document.body) goal.current?.focus();
  }, [state.index]);

  const onSubmit = (text: string) => onState(submit(steps, state, text));
  const hinted = step ? state.hinted.includes(step.id) : false;

  return (
    <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <ol className="pn-panel hidden content-start gap-1 p-3 lg:grid">
        {steps.map((s, i) => (
          <li
            key={s.id}
            aria-current={i === state.index ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-lg px-2 py-2 text-small',
              i === state.index ? 'bg-primary/20 font-semibold' : i > state.index && 'text-muted-foreground',
            )}
          >
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-caption font-bold',
                i < state.index ? 'bg-success/20 text-success' : 'bg-muted',
              )}
            >
              {i < state.index ? <Check className="size-4" role="img" aria-label="Done" /> : i + 1}
            </span>
            {s.title}
          </li>
        ))}
      </ol>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="pn-panel flex items-center gap-1.5 p-2.5 lg:hidden" aria-label={`Step ${Math.min(state.index + 1, steps.length)} of ${steps.length}`}>
          {steps.map((s, i) => (
            <span
              key={s.id}
              className={cn(
                'h-2 flex-1 rounded-full transition-colors',
                i < state.index ? 'bg-success' : i === state.index ? 'bg-primary' : 'bg-muted',
              )}
            />
          ))}
        </div>
        <div className="pn-panel p-4 sm:p-5">
          <p className="pn-label text-primary">{step ? `Step ${state.index + 1} of ${steps.length}` : 'All steps done'}</p>
          <h2 ref={goal} tabIndex={-1} className="mt-1 text-h2 font-bold outline-none">
            {step ? step.title : 'Everything works'}
          </h2>
          {step ? <p className="mt-1 max-w-3xl">{step.brief}</p> : null}
          {step?.link ? (
            <a href={step.link.href} target="_blank" rel="noreferrer" className="pn-btn pn-btn-ghost mt-4 px-4 py-2 text-caption">
              {step.link.label} <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : null}
          {step ? (
            hinted ? (
              <p role="status" className="mt-3 flex gap-2 text-small text-warning">
                <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden /> {step.hint}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => onState(takeHint(steps, state))}
                className="mt-3 inline-flex items-center gap-2 rounded-md py-1 text-small text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Lightbulb className="size-4" aria-hidden /> Show a hint (−5%)
              </button>
            )
          ) : null}
          <div role="status" className="empty:hidden">
            {state.reply ? (
              <p className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-small">{state.reply}</p>
            ) : last ? (
              <p className="mt-3 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-small">
                <span className="font-semibold">{last.title}: done.</span> {last.why}
              </p>
            ) : null}
          </div>
          {step ? null : (
            <>
              {finale}
              <GameButton variant="success" className="mt-5" onClick={onDone}>
                {action} <ChevronsRight className="size-4" aria-hidden />
              </GameButton>
            </>
          )}
        </div>
        {style === 'terminal' ? (
          <Terminal steps={steps} index={state.index} onSubmit={onSubmit} />
        ) : (
          <Wizard steps={steps} index={state.index} onSubmit={onSubmit} />
        )}
      </div>
    </div>
  );
}
