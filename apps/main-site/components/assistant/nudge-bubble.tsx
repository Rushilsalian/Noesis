'use client';

import type { NudgeRule } from '../../lib/assistant/schemas';

/**
 * One contextual message near the launcher. The status container is always rendered so screen readers
 * announce the text when it appears. Never takes focus.
 */
export function NudgeBubble({
  rule,
  onOpen,
  onDismiss,
}: {
  rule: NudgeRule | null;
  onOpen: (rule: NudgeRule) => void;
  onDismiss: (rule: NudgeRule) => void;
}) {
  return (
    <div role="status" className="pointer-events-none fixed bottom-[4.75rem] right-4 z-40 max-w-[min(18rem,calc(100vw-2rem))]">
      {rule ? (
        <div className="pointer-events-auto flex items-start gap-1 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg">
          <button
            type="button"
            onClick={() => onOpen(rule)}
            className="min-h-9 flex-1 rounded-lg px-3 py-2 text-left text-sm text-pretty hover:bg-muted"
          >
            {rule.message}
          </button>
          <button
            type="button"
            onClick={() => onDismiss(rule)}
            aria-label="Dismiss suggestion"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>
  );
}
