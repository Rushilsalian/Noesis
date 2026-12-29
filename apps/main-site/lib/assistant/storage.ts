/**
 * Browser storage helpers (spec §3). Never throw, never store query text.
 * Validation is hand-written to match AssistantStorageSchema / AssistantSessionSchema (tested for
 * equivalence) so the launcher chunk does not pull in Zod.
 */
import type { AssistantSession, AssistantStorage } from './schemas';
import { SESSION_KEY, STORAGE_KEY } from './config';

const EMPTY_STORAGE: AssistantStorage = { visits: 0, lastVisitDay: null, dismissedNudges: [], openedEver: false };
const EMPTY_SESSION: AssistantSession = { nudgeShown: false, opened: false };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function parseStorage(raw: unknown): AssistantStorage | null {
  if (!isRecord(raw)) return null;
  const { visits, lastVisitDay, dismissedNudges, openedEver } = raw;
  if (typeof visits !== 'number' || !Number.isInteger(visits) || visits < 0) return null;
  if (lastVisitDay !== null && typeof lastVisitDay !== 'string') return null;
  if (!Array.isArray(dismissedNudges) || !dismissedNudges.every((d) => typeof d === 'string')) return null;
  if (typeof openedEver !== 'boolean') return null;
  return { visits, lastVisitDay, dismissedNudges: [...dismissedNudges], openedEver };
}

export function parseSession(raw: unknown): AssistantSession | null {
  if (!isRecord(raw)) return null;
  const { nudgeShown, opened } = raw;
  if (typeof nudgeShown !== 'boolean' || typeof opened !== 'boolean') return null;
  return { nudgeShown, opened };
}

function area(kind: 'local' | 'session'): Storage | null {
  try {
    const s = kind === 'local' ? window.localStorage : window.sessionStorage;
    return s ?? null;
  } catch {
    return null;
  }
}

function load<T>(s: Storage, key: string, parse: (v: unknown) => T | null, empty: T): T {
  try {
    const raw = s.getItem(key);
    if (raw === null) return empty;
    const parsed = parse(JSON.parse(raw));
    if (parsed) return parsed;
    s.removeItem(key); // invalid: reset
  } catch {
    try {
      s.removeItem(key);
    } catch {
      /* ignore */
    }
  }
  return empty;
}

function save(s: Storage, key: string, value: unknown): boolean {
  try {
    s.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Persisted state, or null when localStorage is unavailable (nudges are then off). */
export function readStorage(): AssistantStorage | null {
  const s = area('local');
  if (!s) return null;
  try {
    s.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  return load(s, STORAGE_KEY, parseStorage, EMPTY_STORAGE);
}

function updateStorage(fn: (cur: AssistantStorage) => AssistantStorage): AssistantStorage | null {
  const s = area('local');
  const cur = readStorage();
  if (!s || !cur) return null;
  const next = fn(cur);
  return save(s, STORAGE_KEY, next) ? next : null;
}

/** Counts a visit once per calendar day (`todayIso` = YYYY-MM-DD). */
export function recordVisit(todayIso: string): AssistantStorage | null {
  return updateStorage((cur) =>
    cur.lastVisitDay === todayIso ? cur : { ...cur, visits: cur.visits + 1, lastVisitDay: todayIso },
  );
}

export function dismissNudge(id: string): AssistantStorage | null {
  return updateStorage((cur) =>
    cur.dismissedNudges.includes(id) ? cur : { ...cur, dismissedNudges: [...cur.dismissedNudges, id] },
  );
}

export function markOpened(): void {
  updateStorage((cur) => ({ ...cur, openedEver: true }));
  writeSession({ opened: true });
}

export function readSession(): AssistantSession {
  const s = area('session');
  if (!s) return { ...EMPTY_SESSION };
  return load(s, SESSION_KEY, parseSession, { ...EMPTY_SESSION });
}

export function writeSession(patch: Partial<AssistantSession>): AssistantSession {
  const next = { ...readSession(), ...patch };
  const s = area('session');
  if (s) save(s, SESSION_KEY, next);
  return next;
}
