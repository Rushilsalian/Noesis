import { describe, expect, it, vi } from 'vitest';
import { DatasourceError, mapDriverError, withDeadline } from './errors';
import { PoolCache } from './pool-cache';
import { createPgConnector } from './postgres';
import type { PgClientLike, PgPoolLike } from './postgres';

describe('mapDriverError', () => {
  const code = (d: 'postgres' | 'mysql' | 'mssql', e: unknown) => mapDriverError(d, e).code;
  it('maps by code and never keeps the driver message', () => {
    const e = mapDriverError('postgres', Object.assign(new Error('password for user bob is secret123'), { code: '28P01' }));
    expect(e.code).toBe('datasource_auth_failed');
    expect(e.message).toBe('datasource_auth_failed');
    expect(code('postgres', { code: '57014' })).toBe('query_timeout');
    expect(code('postgres', { code: 'ECONNREFUSED' })).toBe('datasource_unreachable');
    expect(code('postgres', { code: '42P01' })).toBe('query_failed');
    expect(code('mysql', { code: 'ER_ACCESS_DENIED_ERROR' })).toBe('datasource_auth_failed');
    expect(code('mysql', { errno: 3024 })).toBe('query_timeout');
    expect(code('mssql', { code: 'ELOGIN' })).toBe('datasource_auth_failed');
    expect(code('mssql', { code: 'ESOCKET' })).toBe('datasource_unreachable');
    expect(code('mssql', { code: 'ETIMEOUT', name: 'ConnectionError' })).toBe('datasource_unreachable');
    expect(code('mssql', { code: 'ETIMEOUT', name: 'RequestError' })).toBe('query_timeout');
    expect(code('mssql', { number: 208 })).toBe('query_failed');
  });
  it('passes DatasourceError through', () => {
    const d = new DatasourceError('blocked_host');
    expect(mapDriverError('postgres', d)).toBe(d);
  });
});

describe('withDeadline', () => {
  it('times out and runs the cleanup', async () => {
    const cleanup = vi.fn();
    await expect(withDeadline(new Promise(() => undefined), 10, cleanup)).rejects.toMatchObject({
      code: 'query_timeout',
    });
    expect(cleanup).toHaveBeenCalledOnce();
  });
  it('honours an abort signal', async () => {
    const ac = new AbortController();
    const cleanup = vi.fn();
    const p = withDeadline(new Promise(() => undefined), 10_000, cleanup, ac.signal);
    ac.abort();
    await expect(p).rejects.toMatchObject({ code: 'query_timeout' });
  });
  it('returns the value when in time', async () => {
    await expect(withDeadline(Promise.resolve(5), 100, () => undefined)).resolves.toBe(5);
  });
});

describe('PoolCache', () => {
  const mk = () => ({ close: vi.fn().mockResolvedValue(undefined) });
  it('evicts least recently used beyond the cap and closes it', () => {
    const c = new PoolCache(2);
    const a = mk();
    const b = mk();
    const d = mk();
    c.set('a', a);
    c.set('b', b);
    c.get('a');
    c.set('d', d);
    expect(c.get('b')).toBeUndefined();
    expect(b.close).toHaveBeenCalledOnce();
    expect(c.get('a')).toBe(a);
    expect(c.size).toBe(2);
  });
  it('expires old entries so DNS is re-resolved', () => {
    let t = 0;
    const c = new PoolCache(5, 1000, () => t);
    const a = mk();
    c.set('a', a);
    t = 1500;
    expect(c.get('a')).toBeUndefined();
    expect(a.close).toHaveBeenCalledOnce();
  });
});

function fakePgPool(failOn?: (text: string) => boolean) {
  const log: { text: string; values?: unknown[] }[] = [];
  const released: boolean[] = [];
  const client: PgClientLike = {
    async query(q, values) {
      const text = typeof q === 'string' ? q : q.text;
      const vals = typeof q === 'string' ? values : q.values;
      log.push({ text, ...(vals ? { values: vals } : {}) });
      if (failOn?.(text)) throw Object.assign(new Error('boom'), { code: '57014' });
      return { rows: [[1], [2], [3]], fields: [{ name: 'n' }] };
    },
    release: (d) => {
      released.push(d === true);
    },
  };
  const pool: PgPoolLike = { connect: async () => client, end: async () => undefined };
  return { pool, log, released };
}

describe('UTC type parsers', () => {
  it('reads timestamp without zone as UTC, date as a plain string, timestamptz as an instant', async () => {
    const { utcTypes, parsePgTimestampUtc } = await import('./postgres');
    expect(parsePgTimestampUtc('2026-03-31 23:30:00').toISOString()).toBe('2026-03-31T23:30:00.000Z');
    expect(utcTypes.getTypeParser(1082)('2026-03-31')).toBe('2026-03-31');
    expect(utcTypes.getTypeParser(1114)('2026-03-31 23:30:00')).toEqual(new Date('2026-03-31T23:30:00Z'));
    const tz = utcTypes.getTypeParser(1184)('2026-03-31 23:30:00+00') as Date;
    expect(tz.toISOString()).toBe('2026-03-31T23:30:00.000Z');
  });
});

describe('postgres/demo connector transaction discipline', () => {
  it('wraps every query in BEGIN READ ONLY + set_config(statement_timeout) + ROLLBACK, with bound values', async () => {
    const { pool, log, released } = fakePgPool();
    const c = createPgConnector(pool);
    await c.execute({ sql: 'select n from t where a = $1', parameters: ['x'] }, { timeoutMs: 7000, maxRows: 10 });
    await c.execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1234, maxRows: 10 });
    expect(log.map((l) => l.text)).toEqual([
      'BEGIN READ ONLY',
      'select set_config($1, $2, true)',
      "select set_config('TimeZone', 'UTC', true)",
      'select n from t where a = $1',
      'ROLLBACK',
      'BEGIN READ ONLY',
      'select set_config($1, $2, true)',
      "select set_config('TimeZone', 'UTC', true)",
      'select 1',
      'ROLLBACK',
    ]);
    expect(log[1]?.values).toEqual(['statement_timeout', '7000']);
    expect(log[3]?.values).toEqual(['x']);
    expect(log[6]?.values).toEqual(['statement_timeout', '1234']);
    expect(released).toEqual([false, false]);
  });
  it('never issues session-level SET', async () => {
    const { pool, log } = fakePgPool();
    await createPgConnector(pool).execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1000, maxRows: 10 });
    expect(log.some((l) => /^\s*set\s/i.test(l.text))).toBe(false);
  });
  it('caps rows and reports truncation', async () => {
    const { pool } = fakePgPool();
    const r = await createPgConnector(pool).execute(
      { sql: 'select 1', parameters: [] },
      { timeoutMs: 1000, maxRows: 2 },
    );
    expect(r.rows).toEqual([[1], [2]]);
    expect(r.truncated).toBe(true);
    expect(r.columns).toEqual(['n']);
  });
  it('destroys the connection and maps the error when a query fails', async () => {
    const { pool, released } = fakePgPool((t) => t.startsWith('select 1'));
    await expect(
      createPgConnector(pool).execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1000, maxRows: 2 }),
    ).rejects.toMatchObject({ code: 'query_timeout' });
    expect(released).toEqual([true]);
  });
});
