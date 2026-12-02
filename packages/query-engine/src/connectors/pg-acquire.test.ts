import { describe, expect, it } from 'vitest';
import { createPgConnector, openPgSession } from './postgres';
import type { PgClientLike, PgPoolLike } from './postgres';

const opts = { timeoutMs: 5000, maxRows: 10 };
const q = { sql: 'select 1', parameters: [] as unknown[] };
const connErr = () => Object.assign(new Error('x'), { code: 'ECONNRESET' });

function okClient(failOn?: (t: string) => boolean): { client: PgClientLike; released: boolean[] } {
  const released: boolean[] = [];
  const client: PgClientLike = {
    async query(qq) {
      const text = typeof qq === 'string' ? qq : qq.text;
      if (failOn?.(text)) throw Object.assign(new Error('boom'), { code: '57014' });
      if (text.startsWith('FETCH')) return { rows: [{ n: 1 }], fields: [{ name: 'n' }] };
      return { rows: [], fields: [] };
    },
    release: (d) => void released.push(d === true),
  };
  return { client, released };
}

function flakyPool(failures: unknown[], failOn?: (t: string) => boolean) {
  const { client, released } = okClient(failOn);
  let calls = 0;
  const pool: PgPoolLike = {
    connect: async () => {
      const f = failures[calls++];
      if (f) throw f;
      return client;
    },
    end: async () => undefined,
  };
  return { pool, released, calls: () => calls };
}

describe('postgres connection acquisition (queue + single retry)', () => {
  it('retries a connection-establishment failure once, with a short jittered backoff', async () => {
    const { pool, calls } = flakyPool([connErr()]);
    const sleeps: number[] = [];
    const c = createPgConnector(pool, { sleep: async (ms) => void sleeps.push(ms), random: () => 0.5 });
    const r = await c.execute(q, opts);
    expect(r.rows).toEqual([[1]]);
    expect(calls()).toBe(2);
    expect(sleeps).toEqual([125]);
  });
  it('gives up after the single retry', async () => {
    const { pool, calls } = flakyPool([connErr(), connErr(), connErr()]);
    const c = createPgConnector(pool, { sleep: async () => undefined });
    await expect(c.execute(q, opts)).rejects.toMatchObject({ code: 'datasource_unreachable' });
    expect(calls()).toBe(2);
  });
  it('does not retry auth failures', async () => {
    const { pool, calls } = flakyPool([Object.assign(new Error('x'), { code: '28P01' })]);
    const c = createPgConnector(pool, { sleep: async () => undefined });
    await expect(c.execute(q, opts)).rejects.toMatchObject({ code: 'datasource_auth_failed' });
    expect(calls()).toBe(1);
  });
  it('does not retry when too little of the deadline remains', async () => {
    let t = 0;
    let calls = 0;
    const pool: PgPoolLike = {
      connect: async () => {
        calls++;
        t += 6500; // the first attempt burned the whole budget queueing
        throw connErr();
      },
      end: async () => undefined,
    };
    const c = createPgConnector(pool, { sleep: async () => undefined, now: () => t });
    await expect(c.execute(q, opts)).rejects.toMatchObject({ code: 'datasource_unreachable' });
    expect(calls).toBe(1);
  });
  it('never retries a mid-query error', async () => {
    const { pool, calls } = flakyPool([], (t) => t.startsWith('DECLARE'));
    const c = createPgConnector(pool, { sleep: async () => undefined });
    await expect(c.execute(q, opts)).rejects.toMatchObject({ code: 'query_timeout' });
    expect(calls()).toBe(1);
  });
  it('bounds time spent queueing behind a busy pool and returns a late client', async () => {
    let late: ((c: PgClientLike) => void) | undefined;
    const { client, released } = okClient();
    const pool: PgPoolLike = {
      connect: () => new Promise<PgClientLike>((res) => void (late = res)),
      end: async () => undefined,
    };
    const c = createPgConnector(pool, { sleep: async () => undefined });
    await expect(
      c.execute(q, { timeoutMs: 20, maxRows: 10, signal: AbortSignal.timeout(5) }),
    ).rejects.toMatchObject({ code: 'query_timeout' });
    late?.(client);
    await new Promise((r) => setTimeout(r, 5));
    expect(released).toEqual([true]);
  });
});

describe('postgres ddl probe', () => {
  const session = (query: PgClientLike['query']) =>
    openPgSession({ connect: async () => ({ query, release: () => undefined }), end: async () => undefined });

  it('opens the probe transaction READ WRITE, maps 42501 to denied, and rolls back', async () => {
    const log: string[] = [];
    const s = await session(async (qq) => {
      const text = typeof qq === 'string' ? qq : qq.text;
      log.push(text);
      if (text.startsWith('CREATE TABLE')) throw Object.assign(new Error('x'), { code: '42501' });
      return { rows: [], fields: [] };
    });
    expect(await s.ddlProbe('noesis_ro_probe_0123abcd')).toEqual({ kind: 'denied', code: '42501' });
    expect(log[0]).toBe('BEGIN READ WRITE');
    expect(log.at(-1)).toBe('ROLLBACK');
  });
  it('reports allowed (a finding) when CREATE succeeds, even if ROLLBACK fails', async () => {
    const s = await session(async (qq) => {
      if ((typeof qq === 'string' ? qq : qq.text) === 'ROLLBACK') throw new Error('x');
      return { rows: [], fields: [] };
    });
    expect(await s.ddlProbe('noesis_ro_probe_0123abcd')).toEqual({ kind: 'allowed' });
  });
  it('rejects a bad probe name before touching the database', async () => {
    const s = await session(async () => {
      throw new Error('should not run');
    });
    await expect(s.ddlProbe('x; drop table y')).rejects.toThrow();
  });
});
