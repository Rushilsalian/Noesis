import { describe, expect, it, vi } from 'vitest';
import { DatasourceError, mapDriverError, withDeadline } from './errors';
import { PoolCache } from './pool-cache';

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
  it('does not close a pool that is in use; closes it when the last call settles', async () => {
    const c = new PoolCache(1);
    const a = mk();
    let release: () => void = () => undefined;
    const busy = c.run(a, () => new Promise<void>((r) => (release = r)));
    c.set('a', a);
    c.set('b', mk()); // evicts 'a' while a call is in flight
    expect(c.get('a')).toBeUndefined();
    expect(a.close).not.toHaveBeenCalled();
    release();
    await busy;
    expect(a.close).toHaveBeenCalledOnce();
  });
  it('closes an idle pool immediately on delete, and a retired pool only once', async () => {
    const c = new PoolCache(5);
    const a = mk();
    c.set('a', a);
    await c.run(a, () => Promise.resolve());
    c.delete('a');
    expect(a.close).toHaveBeenCalledOnce();
    c.delete('a');
    expect(a.close).toHaveBeenCalledOnce();
  });
});

