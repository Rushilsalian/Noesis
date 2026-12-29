'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type Mode = 'lineage' | 'embed';

export interface DatasetProgress {
  readonly best: number;
  readonly max: number;
  readonly stars: number;
  readonly completedAt: string;
}

type ProgressMap = Readonly<Record<string, DatasetProgress>>;

const KEY = 'playnoesis-progress-v1';
const EVENT = 'playnoesis-progress';
const EMPTY: ProgressMap = {};
let cachedRaw: string | null = null;
let cached: ProgressMap = EMPTY;

function read(): ProgressMap {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    cached = parsed && typeof parsed === 'object' ? (parsed as ProgressMap) : EMPTY;
  } catch {
    cached = EMPTY;
  }
  return cached;
}

function subscribe(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export const progressKey = (mode: Mode, slug: string): string => `${mode}:${slug}`;

/** Progress for every dataset, from localStorage. Nothing is sent anywhere. */
export function useProgress(): ProgressMap {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

const noop = () => () => {};

/** False on the server and during hydration, when saved progress is not known yet. */
export function useProgressReady(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function useSaveProgress(): (mode: Mode, slug: string, result: Omit<DatasetProgress, 'completedAt'>) => void {
  return useCallback((mode, slug, result) => {
    const current = read();
    const key = progressKey(mode, slug);
    const prev = current[key];
    if (prev && prev.best >= result.best) return;
    const next = { ...current, [key]: { ...result, completedAt: new Date().toISOString() } };
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      return;
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
}

export function useResetProgress(): () => void {
  return useCallback(() => {
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      return;
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
}
