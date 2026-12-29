'use client';

import { useId, useRef, useState } from 'react';
import { CornerDownLeft, Delete } from 'lucide-react';

/** One input line with optional chips to tap instead of typing. */
export function Prompt({
  label,
  prompt,
  chips = [],
  disabled = false,
  autoFocus = false,
  onSubmit,
}: {
  label: string;
  prompt: string;
  chips?: readonly string[];
  disabled?: boolean;
  autoFocus?: boolean;
  /** Return true to clear the line. */
  onSubmit: (text: string) => boolean;
}) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <div>
      <form
        className="flex items-center gap-2 border-t border-border/70 px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled && text.trim() && onSubmit(text)) setText('');
        }}
      >
        <label htmlFor={id} className="shrink-0 font-mono text-caption text-primary">
          <span aria-hidden>{prompt}</span>
          <span className="sr-only">{label}</span>
        </label>
        <input
          id={id}
          ref={input}
          value={text}
          // On touch screens focus would open the keyboard over the pieces to tap.
          autoFocus={autoFocus && !window.matchMedia('(pointer: coarse)').matches}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={chips.length ? 'Type, or tap the pieces below' : 'Type here'}
          className="min-w-0 flex-1 bg-transparent py-1 font-mono text-body outline-none placeholder:text-muted-foreground sm:text-small"
        />
        {text ? (
          <button
            type="button"
            aria-label="Clear the line"
            onClick={() => {
              setText('');
              input.current?.focus();
            }}
            className="rounded-md p-2 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Delete className="size-4" aria-hidden />
          </button>
        ) : null}
        <button type="submit" disabled={disabled} className="pn-btn px-3 py-2 text-caption">
          Run <CornerDownLeft className="size-4" aria-hidden />
        </button>
      </form>
      {chips.length ? (
        <ul aria-label="Pieces of the command" className="flex flex-wrap gap-2 border-t border-border/70 px-4 py-3">
          {chips.map((c, i) => (
            <li key={`${c}-${i}`}>
              <button
                type="button"
                onClick={() => setText((t) => `${t.trimEnd()}${t.trim() ? ' ' : ''}${c}`)}
                className="rounded-md border border-border bg-muted px-2.5 py-1.5 text-left font-mono text-caption hover:border-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                {c}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
