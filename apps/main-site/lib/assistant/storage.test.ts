// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_KEY, STORAGE_KEY } from './config';
import { AssistantSessionSchema, AssistantStorageSchema } from './schemas';
import { dismissNudge, markOpened, parseSession, parseStorage, readSession, readStorage, recordVisit, writeSession } from './storage';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

let local: Storage;
let session: Storage;
beforeEach(() => {
  local = memoryStorage();
  session = memoryStorage();
  vi.stubGlobal('window', { localStorage: local, sessionStorage: session });
});
afterEach(() => vi.unstubAllGlobals());

describe('storage', () => {
  it('starts empty and counts one visit per day', () => {
    expect(readStorage()?.visits).toBe(0);
    expect(recordVisit('2026-12-17')?.visits).toBe(1);
    expect(recordVisit('2026-12-17')?.visits).toBe(1);
    expect(recordVisit('2026-12-18')?.visits).toBe(2);
    expect(JSON.parse(local.getItem(STORAGE_KEY) ?? '{}').lastVisitDay).toBe('2026-12-18');
  });
  it('persists dismissals once and openedEver', () => {
    dismissNudge('a');
    dismissNudge('a');
    markOpened();
    const s = readStorage();
    expect(s?.dismissedNudges).toEqual(['a']);
    expect(s?.openedEver).toBe(true);
    expect(readSession().opened).toBe(true);
  });
  it('resets invalid data', () => {
    local.setItem(STORAGE_KEY, '{"visits":"x"}');
    expect(readStorage()?.visits).toBe(0);
    local.setItem(STORAGE_KEY, 'not json');
    expect(readStorage()?.visits).toBe(0);
    session.setItem(SESSION_KEY, '[]');
    expect(readSession()).toEqual({ nudgeShown: false, opened: false });
  });
  it('writes session patches', () => {
    expect(writeSession({ nudgeShown: true })).toEqual({ nudgeShown: true, opened: false });
    expect(readSession().nudgeShown).toBe(true);
  });
  it('returns null and never throws when localStorage is unavailable', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage { throw new Error('denied'); },
      get sessionStorage(): Storage { throw new Error('denied'); },
    });
    expect(readStorage()).toBeNull();
    expect(recordVisit('2026-12-17')).toBeNull();
    expect(dismissNudge('a')).toBeNull();
    expect(() => markOpened()).not.toThrow();
    expect(readSession()).toEqual({ nudgeShown: false, opened: false });
  });
  it('stores no query text keys', () => {
    recordVisit('2026-12-17');
    writeSession({ opened: true });
    expect(Object.keys(JSON.parse(local.getItem(STORAGE_KEY) ?? '{}')).sort()).toEqual(['dismissedNudges', 'lastVisitDay', 'openedEver', 'visits']);
    expect(Object.keys(JSON.parse(session.getItem(SESSION_KEY) ?? '{}')).sort()).toEqual(['nudgeShown', 'opened']);
  });
  it('hand validators agree with the Zod schemas', () => {
    const samples: unknown[] = [
      { visits: 1, lastVisitDay: null, dismissedNudges: [], openedEver: false },
      { visits: -1, lastVisitDay: null, dismissedNudges: [], openedEver: false },
      { visits: 1.5, lastVisitDay: null, dismissedNudges: [], openedEver: false },
      { visits: 1, lastVisitDay: 5, dismissedNudges: [], openedEver: false },
      { visits: 1, lastVisitDay: 'x', dismissedNudges: [1], openedEver: false },
      { nudgeShown: true, opened: false },
      { nudgeShown: 1, opened: false },
      null,
      [],
      'x',
    ];
    for (const s of samples) {
      expect(parseStorage(s) !== null).toBe(AssistantStorageSchema.safeParse(s).success);
      expect(parseSession(s) !== null).toBe(AssistantSessionSchema.safeParse(s).success);
    }
  });
});
