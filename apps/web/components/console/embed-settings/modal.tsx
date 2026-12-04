'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@noesis/ui/components/alert';
import { Button } from '@noesis/ui/components/button';

/**
 * Native modal dialog: focus is trapped, Escape closes it and focus returns to the opener.
 * Clicking the backdrop does not close it, so a one-time secret is never dismissed by accident.
 */
export function Modal({
  title,
  onClose,
  children,
  testId,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  testId?: string;
}): ReactNode {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-testid={testId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg backdrop:bg-overlay/50"
    >
      <h2 id={titleId} className="mb-3 text-h3 text-foreground">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

export function ConfirmDialog({
  title,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onCancel,
  children,
  testId,
}: {
  title: string;
  confirmLabel: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
  testId?: string;
}): ReactNode {
  return (
    <Modal title={title} onClose={busy ? () => undefined : onCancel} {...(testId ? { testId } : {})}>
      <div className="mb-4 text-muted-foreground">{children}</div>
      {error ? (
        <Alert variant="destructive" className="mb-3">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy} autoFocus>
          Cancel
        </Button>
        <Button type="button" variant="destructive" onClick={onConfirm} disabled={busy} data-testid="confirm-action">
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
