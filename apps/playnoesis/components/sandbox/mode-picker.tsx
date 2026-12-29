'use client';

import { Cpu, MousePointerClick, TerminalSquare, type LucideIcon } from 'lucide-react';
import { cn } from '@noesis/ui/lib/cn';
import type { Mode } from '../../lib/game/progress';

export type InstallStyle = 'terminal' | 'wizard' | 'real';

export interface StyleInfo {
  readonly name: string;
  readonly body: string;
  readonly facts: string;
}

const ICON: Record<InstallStyle, LucideIcon> = { terminal: TerminalSquare, wizard: MousePointerClick, real: Cpu };

export const STYLES: Readonly<Record<Mode, Readonly<Record<InstallStyle, StyleInfo>>>> = {
  lineage: {
    terminal: { name: 'Guided terminal', body: 'Type or tap the real commands and fix the errors people really hit.', facts: 'Simulated · works on any device' },
    wizard: { name: 'Click-through', body: 'The same steps. Pick the right command or setting each time.', facts: 'Simulated · quickest' },
    real: { name: 'Run it for real', body: 'The published CLI runs in this browser tab on sample SQL files. You see its own output and map.', facts: 'Real CLI · up to 20 MB download' },
  },
  embed: {
    terminal: { name: 'Guided terminal', body: 'Type or tap the real commands, settings and code, and fix the error at the end.', facts: 'Simulated · works on any device' },
    wizard: { name: 'Click-through', body: 'The same steps. Pick the right command or setting each time.', facts: 'Simulated · quickest' },
    real: { name: 'Use your own workspace', body: 'Follow the steps in the real Embed console and your own app.', facts: 'Real product · free account needed' },
  },
};
const ORDER: readonly InstallStyle[] = ['terminal', 'wizard', 'real'];

export function ModePicker({ mode, onPick }: { mode: Mode; onPick: (style: InstallStyle) => void }) {
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {ORDER.map((s) => {
        const Icon = ICON[s];
        const info = STYLES[mode][s];
        return (
          <li key={s}>
            <button
              type="button"
              onClick={() => onPick(s)}
              className="pn-panel flex h-full w-full flex-col items-start p-5 text-left transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Icon className="size-8 text-primary" aria-hidden />
              <span className="mt-4 text-h3 font-bold">{info.name}</span>
              <span className="mt-1 text-small text-muted-foreground">{info.body}</span>
              <span className="mt-auto pt-4 font-mono text-caption text-muted-foreground">{info.facts}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Switch style during the level. Finished steps stay finished. */
export function StyleTabs({ mode, style, onPick }: { mode: Mode; style: InstallStyle; onPick: (style: InstallStyle) => void }) {
  return (
    <div role="group" aria-label="Install style" className="flex flex-wrap gap-1.5">
      {ORDER.map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={s === style}
          onClick={() => onPick(s)}
          className={cn(
            'rounded-lg border px-3 py-1.5 text-small focus-visible:outline-2 focus-visible:outline-ring',
            s === style ? 'border-primary bg-primary/20 font-semibold' : 'border-border text-muted-foreground hover:text-foreground',
          )}
        >
          {STYLES[mode][s].name}
        </button>
      ))}
    </div>
  );
}
