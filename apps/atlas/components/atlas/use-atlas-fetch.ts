'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface FetchState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

interface Settled<T> {
  tag: string;
  data: T | null;
  error: unknown;
}

/**
 * Fetches when `key` changes (null disables), aborting the previous request. While a new request is
 * in flight the previous data stays available so the map and charts do not flash empty.
 */
export function useAtlasFetch<T>(
  key: string | null,
  fn: (signal: AbortSignal) => Promise<T>,
  /** Server-provided data for the first `key`; the first request is skipped, later key changes still fetch. */
  initial?: T | null,
): FetchState<T> {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const [nonce, setNonce] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(() =>
    key !== null && initial ? { tag: `${key}#0`, data: initial, error: null } : null,
  );
  const tag = key === null ? null : `${key}#${nonce}`;
  // The tag whose data is already in `settled`; an effect for that tag has nothing to fetch.
  const haveTag = useRef<string | null>(key !== null && initial ? `${key}#0` : null);

  useEffect(() => {
    if (tag === null || haveTag.current === tag) return undefined;
    const ctl = new AbortController();
    fnRef
      .current(ctl.signal)
      .then((data) => {
        if (ctl.signal.aborted) return;
        haveTag.current = tag;
        setSettled({ tag, data, error: null });
      })
      .catch((error: unknown) => {
        if (!ctl.signal.aborted) setSettled((prev) => ({ tag, data: prev?.data ?? null, error }));
      });
    return () => ctl.abort();
  }, [tag]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  if (tag === null) return { data: null, error: null, loading: false, reload };
  const done = settled?.tag === tag;
  return {
    data: settled?.data ?? null,
    error: done ? settled.error : null,
    loading: !done,
    reload,
  };
}
