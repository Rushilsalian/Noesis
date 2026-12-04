'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { ChartTheme } from './theme';

export type ChartStateKind = 'loading' | 'empty' | 'error';

export interface ChartStateProps {
  kind: ChartStateKind;
  theme: ChartTheme;
  height: number | string;
  message?: string;
  onRetry?: () => void;
}

const DEFAULT_MESSAGE: Record<ChartStateKind, string> = {
  loading: 'Loading chart…',
  empty: 'No data for the selected filters.',
  error: 'This chart could not be loaded.',
};

/** Loading, empty and error placeholders. Errors use role="alert"; loading uses role="status". */
export function ChartState({ kind, theme, height, message, onRetry }: ChartStateProps): ReactNode {
  const text = message ?? DEFAULT_MESSAGE[kind];
  const box: CSSProperties = {
    height,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    textAlign: 'center',
    color: kind === 'error' ? (theme.danger ?? theme.text) : theme.muted,
    fontFamily: theme.fontFamily,
    fontSize: 14,
    border: `1px dashed ${theme.grid}`,
    borderRadius: theme.radius,
    background: kind === 'loading' ? `color-mix(in srgb, ${theme.grid} 35%, transparent)` : 'transparent',
  };
  return (
    <div
      style={box}
      role={kind === 'error' ? 'alert' : 'status'}
      aria-live={kind === 'error' ? 'assertive' : 'polite'}
      aria-busy={kind === 'loading' ? true : undefined}
      data-state={kind}
    >
      <span>{text}</span>
      {kind === 'error' && onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          style={{
            font: 'inherit',
            color: theme.text,
            background: theme.background,
            border: `1px solid ${theme.grid}`,
            borderRadius: theme.radius,
            padding: '6px 12px',
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}
