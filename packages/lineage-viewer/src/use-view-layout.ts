import { useEffect, useRef, useState } from 'react';
import type { ViewModel } from './clustering';
import { LayoutCancelled, ViewLayouter, type ViewLayout } from './layout/view-layout';
import type { LayoutCache } from './layout-cache';
import type { LayoutEngine } from './layout/types';

export type LayoutState =
  | { status: 'loading'; ready: { view: ViewModel; layout: ViewLayout } | null }
  | { status: 'ready'; ready: { view: ViewModel; layout: ViewLayout } }
  | { status: 'error'; message: string; ready: { view: ViewModel; layout: ViewLayout } | null };

interface Settled {
  view: ViewModel;
  attempt: number;
  ready?: { view: ViewModel; layout: ViewLayout };
  error?: string;
}

/**
 * Lays out `view` in the engine's worker. While a new layout is computed the previous one stays
 * available (`ready`) so the canvas does not blank out. `attempt` lets the UI retry after an error.
 */
export function useViewLayout(
  view: ViewModel,
  sha: string,
  createEngine: () => LayoutEngine,
  attempt: number,
  persist?: () => Promise<LayoutCache>,
): LayoutState {
  const layouterRef = useRef<ViewLayouter | null>(null);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [lastGood, setLastGood] = useState<{ view: ViewModel; layout: ViewLayout } | null>(null);
  const createEngineRef = useRef(createEngine);
  const persistRef = useRef(persist);
  useEffect(() => {
    createEngineRef.current = createEngine;
    persistRef.current = persist;
  }, [createEngine, persist]);

  useEffect(
    () => () => {
      layouterRef.current?.dispose();
      layouterRef.current = null;
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        layouterRef.current ??= new ViewLayouter(createEngineRef.current(), persistRef.current);
        const layout = await layouterRef.current.layout(view, sha, () => cancelled);
        if (cancelled) return;
        const ready = { view, layout };
        setSettled({ view, attempt, ready });
        setLastGood(ready);
      } catch (error) {
        if (cancelled || error instanceof LayoutCancelled) return;
        // A failed worker is unusable; drop it so a retry builds a fresh one.
        layouterRef.current?.dispose();
        layouterRef.current = null;
        setSettled({ view, attempt, error: error instanceof Error ? error.message : 'Layout failed' });
      }
    })();
    return () => {
      cancelled = true;
      // A superseded layout must not keep the worker busy.
      layouterRef.current?.cancelInFlight();
    };
  }, [view, sha, attempt]);

  if (settled && settled.view === view && settled.attempt === attempt) {
    if (settled.ready) return { status: 'ready', ready: settled.ready };
    return { status: 'error', message: settled.error ?? 'Layout failed', ready: lastGood };
  }
  return { status: 'loading', ready: lastGood };
}
