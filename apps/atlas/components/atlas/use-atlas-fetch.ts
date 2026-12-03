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
export function useAtlasFetch<T>(key: string | null, fn: (signal: AbortSignal) => Promise<T>): FetchState<T> {
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const [nonce, setNonce] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const tag = key === null ? null : `${key}#${nonce}`;

  useEffect(() => {
    if (tag === null) return undefined;
    const ctl = new AbortController();
    fnRef
      .current(ctl.signal)
      .then((data) => {
        if (!ctl.signal.aborted) setSettled({ tag, data, error: null });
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
