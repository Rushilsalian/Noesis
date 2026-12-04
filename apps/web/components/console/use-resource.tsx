'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { RotateCw, type LucideIcon } from 'lucide-react';
import { Button } from '@noesis/ui/components/button';
import { EmptyState as UiEmptyState, ErrorState as UiErrorState, LoadingState as UiLoadingState } from '@noesis/ui/layout/states';
import { describeError, type ApiResult, type ClientError } from './api';

export interface KeyedQuery<T> {
  /** idle: key is null. loading: fetching (data may be stale). ready / error: result for the current key. */
  phase: 'idle' | 'loading' | 'ready' | 'error';
  /** Last successful data, possibly from a previous key (keep it on screen while refreshing). */
  data: T | null;
  error: ClientError | null;
  set: (data: T) => void;
}

/**
 * Runs `run` whenever `key` changes (null = do nothing), optionally debounced. State is only set
 * from the promise callback, and the phase is derived by comparing keys, so there is no
 * synchronous setState inside the effect.
 */
export function useKeyedQuery<T>(
  key: string | null,
  run: (signal: AbortSignal) => Promise<ApiResult<T>>,
  delayMs = 0,
): KeyedQuery<T> {
  const [last, setLast] = useState<{ key: string; result: ApiResult<T> } | null>(null);
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });

  useEffect(() => {
    if (key === null) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      runRef
        .current(ctl.signal)
        .then((result) => {
          if (!ctl.signal.aborted) setLast({ key, result });
        })
        .catch(() => undefined); // aborted
    }, delayMs);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [key, delayMs]);

  const set = useCallback(
    (data: T) => {
      if (key !== null) setLast({ key, result: { ok: true, data, status: 200 } });
    },
    [key],
  );

  const stale = last !== null && last.result.ok ? last.result.data : null;
  if (key === null) return { phase: 'idle', data: stale, error: null, set };
  if (last === null || last.key !== key) return { phase: 'loading', data: stale, error: null, set };
  if (last.result.ok) return { phase: 'ready', data: last.result.data, error: null, set };
  return { phase: 'error', data: null, error: last.result.error, set };
}

export type ResourceState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: ClientError }
  | { status: 'ready'; data: T };

/**
 * Loads on mount and on `reload()`. Keeps stale data visible while reloading.
 * With `initial` (data the server already fetched) the mount-time request is skipped, so the
 * page renders ready on first paint; `reload()` still refetches.
 */
export function useResource<T>(
  load: () => Promise<ApiResult<T>>,
  initial?: T,
): {
  state: ResourceState<T>;
  reload: () => void;
  setData: (data: T) => void;
} {
  const [n, setN] = useState(0);
  const [seed, setSeed] = useState<T | null>(initial ?? null);
  const skip = n === 0 && initial !== undefined;
  const q = useKeyedQuery<T>(skip ? null : `load:${n}`, () => load());
  const reload = useCallback(() => setN((x) => x + 1), []);
  const setQuery = q.set;
  const setData = useCallback(
    (data: T) => {
      setSeed(data);
      setQuery(data);
    },
    [setQuery],
  );
  const data = q.phase === 'error' ? null : (q.data ?? seed);
  let state: ResourceState<T>;
  if (data !== null) state = { status: 'ready', data };
  else if (q.phase === 'error' && q.error) state = { status: 'error', error: q.error };
  else state = { status: 'loading' };
  return { state, reload, setData };
}

export function LoadingState({
  label = 'Loading',
  rows = 3,
  rowHeight = 56,
}: {
  label?: string | undefined;
  rows?: number;
  rowHeight?: number;
}): ReactNode {
  return (
    <div data-testid="state-loading">
      <UiLoadingState label={`${label}…`} rows={rows} rowHeight={rowHeight} />
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
}: {
  error: ClientError;
  onRetry?: () => void;
}): ReactNode {
  return (
    <div data-testid="state-error">
      <UiErrorState
        title="Something went wrong"
        action={
          onRetry ? (
            <Button type="button" variant="outline" onClick={onRetry}>
              <RotateCw aria-hidden="true" />
              Try again
            </Button>
          ) : undefined
        }
      >
        <span data-error-code={error.code}>{describeError(error)}</span>
      </UiErrorState>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
  icon,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}): ReactNode {
  return (
    <div data-testid="state-empty">
      <UiEmptyState title={title} action={action} {...(icon ? { icon } : {})}>
        {children}
      </UiEmptyState>
    </div>
  );
}

/** Renders loading, error, then the ready view. Empty handling is up to the caller. */
export function ResourceView<T>({
  state,
  reload,
  loadingLabel,
  loadingRows,
  loadingRowHeight,
  children,
}: {
  state: ResourceState<T>;
  reload: () => void;
  loadingLabel?: string | undefined;
  /** Reserve roughly the final height so content arriving does not shift the page. */
  loadingRows?: number;
  loadingRowHeight?: number;
  children: (data: T) => ReactNode;
}): ReactNode {
  if (state.status === 'loading') {
    return (
      <LoadingState
        label={loadingLabel}
        {...(loadingRows !== undefined ? { rows: loadingRows } : {})}
        {...(loadingRowHeight !== undefined ? { rowHeight: loadingRowHeight } : {})}
      />
    );
  }
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={reload} />;
  return <>{children(state.data)}</>;
}
