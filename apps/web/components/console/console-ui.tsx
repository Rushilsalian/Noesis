'use client';

import { useId, useSyncExternalStore, type ReactNode } from 'react';
import { darkTheme, lightTheme, type ChartTheme } from '@noesis/charts';

export const selectClass =
  'w-full rounded-md border border-border bg-background px-3 py-2 text-foreground';
export const secondaryButton =
  'rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface disabled:opacity-60';
export const dangerButton =
  'rounded-md border border-danger px-3 py-1.5 text-sm text-danger hover:bg-surface disabled:opacity-60';

function subscribeDark(cb: () => void): () => void {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** Stable theme objects (charts memoise on identity), following the OS colour scheme like the app CSS. */
export function useChartTheme(): ChartTheme {
  const dark = useSyncExternalStore(
    subscribeDark,
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    () => false,
  );
  return dark ? darkTheme : lightTheme;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}): ReactNode {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Label + control + hint/error wiring. `children` receives ids for aria attributes. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: (p: { id: string; describedBy: string | undefined; invalid: true | undefined }) => ReactNode;
}): ReactNode {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({ id, describedBy, invalid: error ? true : undefined })}
      {error ? (
        <p id={`${id}-err`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const BADGE_TONES = {
  ok: 'border-emerald-600 text-emerald-700 dark:text-emerald-400',
  bad: 'border-danger text-danger',
  neutral: 'border-border text-muted',
} as const;

export function Badge({
  tone = 'neutral',
  children,
  testId,
}: {
  tone?: keyof typeof BADGE_TONES;
  children: ReactNode;
  testId?: string;
}): ReactNode {
  return (
    <span
      data-testid={testId}
      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${BADGE_TONES[tone]}`}
    >
      {children}
    </span>
  );
}
