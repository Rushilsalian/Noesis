import { describe, expect, it } from 'vitest';
import { advanceCursor, initialCursor, parseCursor, resumeCursor, shiftDays, startCursorFor } from './cursor';
import type { IngestDb } from './db';

describe('cursor', () => {
  it('round-trips through parseCursor and rejects junk', () => {
    const c = initialCursor('2024-01-01');
    expect(parseCursor(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(() => parseCursor({ v: 2 })).toThrow();
    expect(() => parseCursor({ ...c, extra: 1 })).toThrow();
    expect(() => initialCursor('01-01-2024')).toThrow();
  });

  it('advance moves the watermark forward only', () => {
    const c0 = initialCursor('2024-01-01');
    const c1 = advanceCursor(c0, { district: 'Thane', nextPage: 1, maxRegistrationDate: '2024-05-01', done: false });
    expect(c1).toMatchObject({ district: 'Thane', page: 1, watermark: '2024-05-01', done: false });
    const c2 = advanceCursor(c1, { district: 'Thane', nextPage: 2, maxRegistrationDate: '2024-03-01', done: false });
    expect(c2.watermark).toBe('2024-05-01');
    const c3 = advanceCursor(c2, { district: 'Thane', nextPage: 2, maxRegistrationDate: null, done: true });
    expect(c3.watermark).toBe('2024-05-01');
    expect(c3.done).toBe(true);
  });

  it('resume: no previous or garbage starts fresh at since', () => {
    expect(resumeCursor({ previous: null, since: '2024-01-01' })).toEqual(initialCursor('2024-01-01'));
    expect(resumeCursor({ previous: { nope: 1 }, since: '2024-01-01' })).toEqual(initialCursor('2024-01-01'));
  });

  it('resume: an unfinished cursor for the same window continues exactly there', () => {
    const prev = advanceCursor(initialCursor('2024-01-01'), { district: 'Palghar', nextPage: 7, maxRegistrationDate: '2024-09-09', done: false });
    expect(resumeCursor({ previous: prev, since: '2024-01-01' })).toEqual(prev);
  });

  it('resume: an unfinished cursor for a different window restarts', () => {
    const prev = advanceCursor(initialCursor('2024-01-01'), { district: 'Palghar', nextPage: 7, maxRegistrationDate: '2024-09-09', done: false });
    expect(resumeCursor({ previous: prev, since: '2023-06-01' })).toEqual(initialCursor('2023-06-01'));
  });

  it('resume: a finished cursor becomes an incremental window with overlap, never before since', () => {
    const done = advanceCursor(initialCursor('2024-01-01'), { district: null, nextPage: 0, maxRegistrationDate: '2024-09-09', done: true });
    expect(resumeCursor({ previous: done, since: '2024-01-01' })).toEqual(initialCursor('2024-09-06'));
    expect(resumeCursor({ previous: done, since: '2024-12-01' })).toEqual(initialCursor('2024-12-01'));
    expect(resumeCursor({ previous: done, since: '2024-01-01', overlapDays: 0 }).since).toBe('2024-09-09');
  });

  it('shiftDays crosses month and year boundaries', () => {
    expect(shiftDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftDays('2024-01-01', -1)).toBe('2023-12-31');
  });
});

describe('startCursorFor', () => {
  function dbWith(result: { data: unknown; error: unknown }) {
    const calls: string[] = [];
    const q = {
      select: () => q,
      eq: () => q,
      not: (col: string, op: string) => {
        calls.push(`${col} ${op}`);
        return q;
      },
      order: () => q,
      limit: () => Promise.resolve(result),
    };
    return { db: { from: () => q } as unknown as IngestDb, calls };
  }

  it('filters out runs without a cursor and resumes an unfinished one', async () => {
    const prev = { ...initialCursor('2024-01-01'), page: 4 };
    const { db, calls } = dbWith({ data: [{ cursor: prev }], error: null });
    expect(await startCursorFor(db, 's', '2024-01-01')).toEqual(prev);
    expect(calls).toEqual(['cursor is']);
  });

  it('starts fresh with no previous cursor, and fails on a read error', async () => {
    expect(await startCursorFor(dbWith({ data: [], error: null }).db, 's', '2024-02-01')).toEqual(initialCursor('2024-02-01'));
    await expect(startCursorFor(dbWith({ data: null, error: { message: 'x' } }).db, 's', '2024-02-01')).rejects.toMatchObject({
      code: 'rpc_failed',
    });
  });
});
