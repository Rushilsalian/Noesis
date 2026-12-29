import { cn } from '@noesis/ui/lib/cn';
import type { Line, Step, Surface, Tone } from '../../lib/sandbox/types';

export const SURFACE_NAME: Record<Surface, string> = {
  shell: 'PowerShell',
  sql: 'SQL editor',
  console: 'Noesis console',
  editor: 'Code editor',
};
export const PROMPT: Record<Surface, string> = { shell: 'PS C:\\work>', sql: 'sql>', console: 'set', editor: 'code' };

const TONE: Record<Tone, string> = {
  out: 'text-foreground',
  dim: 'text-muted-foreground',
  ok: 'text-success',
  error: 'text-danger',
};

export function Lines({ lines }: { lines: readonly Line[] }) {
  return lines.map((l, i) => (
    <p key={i} className={cn('whitespace-pre-wrap break-words', TONE[l.tone ?? 'out'])}>
      {l.text}
    </p>
  ));
}

export function Snippet({ step }: { step: Step }) {
  if (!step.snippet) return null;
  const [before, after] = step.snippet.split('___');
  return (
    <pre tabIndex={0} aria-label="Code for this step" className="overflow-x-auto rounded-lg border bg-background/70 p-3 font-mono text-caption leading-relaxed focus-visible:outline-2 focus-visible:outline-ring">
      <code>
        {before}
        {after === undefined ? null : (
          <>
            <mark className="pn-pulse rounded bg-warning/30 px-1.5 font-bold text-warning">gap</mark>
            {after}
          </>
        )}
      </code>
    </pre>
  );
}

export function Options({ options, onPick }: { options: readonly string[]; onPick: (text: string) => void }) {
  return (
    <ul className="grid grid-cols-1 gap-2">
      {options.map((o) => (
        <li key={o}>
          <button
            type="button"
            onClick={() => onPick(o)}
            className="w-full rounded-lg [overflow-wrap:anywhere] border border-border bg-background/50 px-4 py-3 text-left font-mono text-small transition-colors hover:border-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {o}
          </button>
        </li>
      ))}
    </ul>
  );
}
