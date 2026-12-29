import { useEffect, useRef, useState } from 'react';
import type { LayoutCache } from '../layout-cache';
import { LayoutCancelled, type LayoutEngine, type LayoutRequest, type LayoutResult } from '../layout/types';
import { fnv1a } from '../model';

export type ErLayoutState =
  | { status: 'loading' }
  | { status: 'ready'; layout: LayoutResult }
  | { status: 'error'; message: string };

interface Settled {
  request: LayoutRequest;
  attempt: number;
  layout?: LayoutResult;
  error?: string;
}

/** Card sizes are part of the key: expanding one card moves its neighbours. */
export function erLayoutKey(sha: string, request: LayoutRequest): string {
  const parts = [
    ...request.nodes.map((n) => `${n.id}:${n.width}x${n.height}`),
    ...request.edges.map((e) => `${e.source}>${e.target}`),
  ];
  return `er|${sha}|${fnv1a(parts)}`;
}

function isLayoutFor(value: unknown, request: LayoutRequest): value is LayoutResult {
  if (typeof value !== 'object' || value === null) return false;
  const { positions } = value as Partial<LayoutResult>;
  return typeof positions === 'object' && positions !== null && request.nodes.every((n) => n.id in positions);
}

/** Lays the cards out in the engine's worker, reusing a stored layout when there is one. */
export function useErLayout(
  request: LayoutRequest,
  sha: string,
  createEngine: () => LayoutEngine,
  attempt: number,
  openCache: () => Promise<LayoutCache>,
): ErLayoutState {
  const engineRef = useRef<LayoutEngine | null>(null);
  const [settled, setSettled] = useState<Settled | null>(null);

  useEffect(
    () => () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    let running = false;
    void (async () => {
      const key = erLayoutKey(sha, request);
      const cache = await openCache().catch(() => null);
      const stored = await cache?.get(key).catch(() => null);
      if (cancelled) return;
      if (isLayoutFor(stored, request)) {
        setSettled({ request, attempt, layout: stored });
        return;
      }
      try {
        engineRef.current ??= createEngine();
        running = true;
        const layout = await engineRef.current.layout(request);
        running = false;
        if (cancelled) return;
        setSettled({ request, attempt, layout });
        void cache?.put(key, layout).catch(() => undefined);
      } catch (error) {
        running = false;
        if (cancelled || error instanceof LayoutCancelled) return;
        // A failed worker is unusable; a retry builds a fresh one.
        engineRef.current?.dispose();
        engineRef.current = null;
        setSettled({ request, attempt, error: error instanceof Error ? error.message : 'Layout failed' });
      }
    })();
    return () => {
      cancelled = true;
      if (running) engineRef.current?.cancel();
    };
  }, [request, sha, createEngine, attempt, openCache]);

  if (settled === null || settled.request !== request || settled.attempt !== attempt) return { status: 'loading' };
  if (settled.layout) return { status: 'ready', layout: settled.layout };
  return { status: 'error', message: settled.error ?? 'Layout failed' };
}
