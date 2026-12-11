import { EventEmitter } from 'node:events';
import net from 'node:net';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { DatasourceError } from './errors';
import { RowBudget } from './limits';
import { createPinnedConnector, streamRequest } from './mssql';
import type { MssqlTarget } from './mssql';
import { streamMysqlRows } from './mysql-stream';
import { createPgConnector, demoTargetFromUrl, parsePgTimestampUtc, utcTypes } from './postgres';
import type { PgClientLike, PgPoolLike } from './postgres';

/** Fake pg client implementing the cursor protocol: DECLARE then FETCH FORWARD n. */
function fakePgPool(opts: { failOn?: (text: string) => boolean; totalRows?: number } = {}) {
  const log: { text: string; values?: unknown[] }[] = [];
  const released: boolean[] = [];
  let served = 0;
  let delivered = 0;
  const client: PgClientLike = {
    async query(q, values) {
      const text = typeof q === 'string' ? q : q.text;
      const vals = typeof q === 'string' ? values : q.values;
      log.push({ text, ...(vals ? { values: vals } : {}) });
      if (opts.failOn?.(text)) throw Object.assign(new Error('boom'), { code: '57014' });
      const m = /^FETCH FORWARD (\d+) FROM/.exec(text);
      if (m) {
        const want = Number(m[1]);
        const total = opts.totalRows ?? 3;
        const n = Math.max(0, Math.min(want, total - served));
        const rows = Array.from({ length: n }, (_, i) => [served + i + 1]);
        served += n;
        delivered += n;
        return { rows, fields: [{ name: 'n' }] };
      }
      return { rows: [], fields: [] };
    },
    release: (d) => {
      released.push(d === true);
    },
  };
  const pool: PgPoolLike = { connect: async () => client, end: async () => undefined };
  return { pool, log, released, delivered: () => delivered };
}

describe('UTC type parsers', () => {
  it('reads timestamp without zone as UTC, date as a plain string, timestamptz as an instant', () => {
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
      'DECLARE noesis_cur NO SCROLL CURSOR FOR select n from t where a = $1',
      'FETCH FORWARD 11 FROM noesis_cur',
      'ROLLBACK',
      'BEGIN READ ONLY',
      'select set_config($1, $2, true)',
      "select set_config('TimeZone', 'UTC', true)",
      'DECLARE noesis_cur NO SCROLL CURSOR FOR select 1',
      'FETCH FORWARD 11 FROM noesis_cur',
      'ROLLBACK',
    ]);
    expect(log[1]?.values).toEqual(['statement_timeout', '7000']);
    expect(log[3]?.values).toEqual(['x']);
    expect(log[7]?.values).toEqual(['statement_timeout', '1234']);
    expect(released).toEqual([false, false]);
  });
  it('never issues session-level SET', async () => {
    const { pool, log } = fakePgPool();
    await createPgConnector(pool).execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1000, maxRows: 10 });
    expect(log.some((l) => /^\s*set\s/i.test(l.text))).toBe(false);
  });
  it('caps rows and reports truncation', async () => {
    const { pool } = fakePgPool();
    const r = await createPgConnector(pool).execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1000, maxRows: 2 });
    expect(r.rows).toEqual([[1], [2]]);
    expect(r.truncated).toBe(true);
    expect(r.columns).toEqual(['n']);
  });
  it('stops fetching after maxRows + 1 rows even if the server returns millions', async () => {
    const { pool, delivered, log } = fakePgPool({ totalRows: 1_000_000 });
    const r = await createPgConnector(pool).execute(
      { sql: 'select 1', parameters: [] },
      { timeoutMs: 1000, maxRows: 450 },
    );
    expect(r.rows).toHaveLength(450);
    expect(r.truncated).toBe(true);
    expect(delivered()).toBeLessThanOrEqual(451);
    expect(log.filter((l) => l.text.startsWith('FETCH')).length).toBeLessThanOrEqual(3);
  });
  it('does not flag truncation when the result is exactly maxRows', async () => {
    const { pool } = fakePgPool({ totalRows: 3 });
    const r = await createPgConnector(pool).execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1000, maxRows: 3 });
    expect(r.rows).toHaveLength(3);
    expect(r.truncated).toBe(false);
  });
  it('destroys the connection and maps the error when a query fails', async () => {
    const { pool, released } = fakePgPool({ failOn: (t) => t.startsWith('DECLARE') });
    await expect(
      createPgConnector(pool).execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1000, maxRows: 2 }),
    ).rejects.toMatchObject({ code: 'query_timeout' });
    expect(released).toEqual([true]);
  });
});

describe('reviewer exploit: hostile server ignoring LIMIT', () => {
  it('only issues bounded FETCH statements and rejects a server that over-delivers', async () => {
    const objectQueries: string[] = [];
    const huge = {
      rows: new Proxy([], {
        get: (t, p) => (p === 'length' ? 1_000_000 : p === 'slice' ? () => [] : (t as never)[p as never]),
      }),
      fields: [{ name: 'a' }],
    };
    const client = {
      query: async (q: unknown) => {
        if (typeof q === 'object' && q !== null) {
          const text = (q as { text: string }).text;
          objectQueries.push(text);
          if (text.startsWith('FETCH')) return huge;
        }
        return { rows: [], fields: [] };
      },
      release() {},
    };
    const maxRows = 10;
    const c = createPgConnector({ connect: async () => client, end: async () => {} } as unknown as PgPoolLike);
    await expect(c.execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1000, maxRows })).rejects.toMatchObject({
      code: 'query_failed',
    });
    expect(objectQueries.length).toBeGreaterThan(0);
    for (const text of objectQueries) {
      const m = /^FETCH FORWARD (\d+) FROM noesis_cur$/.exec(text);
      expect(m).not.toBeNull();
      expect(Number(m?.[1])).toBeLessThanOrEqual(maxRows + 1);
    }
  });
});

describe('RowBudget', () => {
  it('stops at maxRows + 1 and flags truncation', () => {
    const b = new RowBudget(2);
    expect(b.push([1])).toBe(true);
    expect(b.push([2])).toBe(true);
    expect(b.truncated).toBe(false);
    expect(b.push([3])).toBe(false);
    expect(b.truncated).toBe(true);
    expect(b.rows).toEqual([[1], [2]]);
  });
  it('stops when the byte budget is exceeded', () => {
    const b = new RowBudget(1_000_000, 100);
    expect(b.push(['x'.repeat(60)])).toBe(true);
    expect(b.push(['x'.repeat(60)])).toBe(false);
    expect(b.truncated).toBe(true);
  });
});

describe('demo TLS', () => {
  const url = 'postgresql://noesis_demo_reader.abcd:pw@aws-0-x.pooler.supabase.com:6543/postgres';
  const pem = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
  it('fails closed with internal when the CA is missing or not a PEM', () => {
    for (const ca of [undefined, '', '   ', 'not a cert']) {
      expect(() => demoTargetFromUrl(url, ca)).toThrowError(expect.objectContaining({ code: 'internal' }));
    }
  });
  it('verifies the certificate against the CA with SNI', () => {
    const t = demoTargetFromUrl(url, pem.replace(/\n/g, '\\n'));
    expect(t.ssl).toEqual({ ca: pem, rejectUnauthorized: true, servername: 'aws-0-x.pooler.supabase.com' });
    expect(t.user).toBe('noesis_demo_reader.abcd');
  });
});

describe('mssql pinned connector (SSRF via server routing redirects)', () => {
  const target = (over: Partial<MssqlTarget> = {}): MssqlTarget => ({
    host: '127.0.0.1',
    serverName: 'db.example.com',
    port: 1433,
    database: 'd',
    user: 'u',
    password: 'p',
    trustServerCertificate: false,
    ...over,
  });
  const listen = async (onConn: (s: net.Socket) => void) => {
    const server = net.createServer(onConn);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    return { server, port: (server.address() as net.AddressInfo).port };
  };

  it('refuses a routing redirect to any other host without opening a socket', async () => {
    let connections = 0;
    const { server, port } = await listen((s) => {
      connections++;
      s.destroy();
    });
    try {
      const connect = createPinnedConnector(target({ port }));
      // A fake routing response makes tedious reconnect to an internal address / another host.
      for (const host of ['169.254.169.254', '10.0.0.5', 'evil.example.com', 'localhost']) {
        await expect(connect({ host, port })).rejects.toMatchObject({ code: 'blocked_host' });
      }
      expect(connections).toBe(0);
    } finally {
      server.close();
    }
  });

  it('re-validates every hop and connects only to the validated IP', async () => {
    const { server, port } = await listen((s) => s.end());
    try {
      let calls = 0;
      const connect = createPinnedConnector(
        target({
          port,
          revalidate: async () => {
            calls++;
            return '127.0.0.1';
          },
        }),
      );
      (await connect({ host: '127.0.0.1', port })).destroy();
      (await connect({ host: '127.0.0.1', port })).destroy();
      expect(calls).toBe(2);
    } finally {
      server.close();
    }
  });

  it('rejects a hop whose re-validation now fails (DNS rebinding to a blocked address)', async () => {
    const connect = createPinnedConnector(
      target({
        revalidate: async () => {
          throw new DatasourceError('blocked_host');
        },
      }),
    );
    await expect(connect({ host: '127.0.0.1', port: 1433 })).rejects.toMatchObject({ code: 'blocked_host' });
  });
});

describe('mssql streaming row cap', () => {
  function fakeRequest(rowCount: number) {
    const ee = new EventEmitter() as EventEmitter & {
      arrayRowMode: boolean;
      stream: boolean;
      cancel: () => void;
      query: (t: string) => void;
    };
    let cancelled = false;
    let emitted = 0;
    ee.cancel = () => {
      cancelled = true;
      setImmediate(() => ee.emit('error', Object.assign(new Error('canceled'), { code: 'ECANCEL' })));
    };
    ee.query = () => {
      setImmediate(() => {
        ee.emit('recordset', [{ index: 0, name: 'a' }]);
        for (let i = 0; i < rowCount && !cancelled; i++) {
          emitted++;
          ee.emit('row', [i]);
        }
        if (!cancelled) ee.emit('done', {});
      });
    };
    return {
      req: ee as unknown as Parameters<typeof streamRequest>[0],
      emitted: () => emitted,
      cancelled: () => cancelled,
    };
  }
  it('cancels the request once maxRows + 1 rows arrive', async () => {
    const f = fakeRequest(1_000_000);
    const r = await streamRequest(f.req, 'select 1', 5);
    expect(r.rows).toHaveLength(5);
    expect(r.truncated).toBe(true);
    expect(r.columns).toEqual(['a']);
    expect(f.cancelled()).toBe(true);
    expect(f.emitted()).toBeLessThanOrEqual(6);
  });
  it('completes normally under the cap', async () => {
    const f = fakeRequest(3);
    const r = await streamRequest(f.req, 'select 1', 5);
    expect(r.rows).toHaveLength(3);
    expect(r.truncated).toBe(false);
    expect(f.cancelled()).toBe(false);
  });
});

describe('mysql streaming row cap', () => {
  it('destroys the stream once maxRows + 1 rows arrive and reports the connection as aborted', async () => {
    let produced = 0;
    const stream = new Readable({
      objectMode: true,
      read() {
        produced++;
        this.push([produced]);
      },
    });
    const query = Object.assign(new EventEmitter(), { stream: () => stream });
    const conn = { connection: { execute: () => query } } as unknown as Parameters<typeof streamMysqlRows>[0];
    const r = await streamMysqlRows(conn, 'select 1', [], 4);
    expect(r.aborted).toBe(true);
    expect(r.budget.rows).toHaveLength(4);
    expect(r.budget.truncated).toBe(true);
    expect(produced).toBeLessThan(100);
    expect(stream.destroyed).toBe(true);
  });
});
