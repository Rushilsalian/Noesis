import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { compileQuery } from '../compiler';
import { dataset, spec } from '../compiler/fixtures';
import { MSSQL_WRITABLE_SQL, PG_CATALOG_SQL, PG_MEMBERSHIP_SQL } from '../readonly/check';
import { coerceScalar } from '../validate';
import { streamMysqlRows } from './mysql-stream';
import { createPgConnector, isRetryableConnectError, openPgSession } from './postgres';
import type { PgClientLike, PgPoolLike } from './postgres';

const opts = { timeoutMs: 5000, maxRows: 10 };
const q = { sql: 'select 1', parameters: [] as unknown[] };

function fakeMysql() {
  const sent: { kind: string; sql: string; values: unknown[] }[] = [];
  const mk = (kind: string) => (o: { sql: string; values: unknown[] }) => {
    sent.push({ kind, sql: o.sql, values: o.values });
    const cmd = new EventEmitter() as EventEmitter & { stream: () => Readable };
    cmd.stream = () => Readable.from([]);
    return cmd;
  };
  return { sent, conn: { connection: { query: mk('query'), execute: mk('execute') } } };
}

describe('mysql: values are bound server-side (S1)', () => {
  it('streams through execute(), never query(), so a GBK charset trick cannot end the literal', async () => {
    const payload = "俿' or 1=1 -- ";
    const compiled = compileQuery({
      spec: spec({ measures: ['revenue'], filters: [{ field: 'region', op: 'eq', value: payload }] }),
      dataset,
      dialect: 'mysql',
      scope: { kind: 'tenant', value: 'tenant-a' },
    });
    const { sent, conn } = fakeMysql();
    await streamMysqlRows(conn as never, compiled.sql, compiled.parameters, 10);
    expect(sent.map((s) => s.kind)).toEqual(['execute']);
    expect(sent[0]!.sql).not.toContain('or 1=1');
    expect(sent[0]!.values).toContain(payload);
  });
  it('sends safe integers as strings (LIMIT ? must not be a DOUBLE) and keeps other values', async () => {
    const { sent, conn } = fakeMysql();
    await streamMysqlRows(conn as never, 'select ? , ?, ?, ?', [501, 1.5, 'x', undefined], 10);
    expect(sent[0]!.values).toEqual(['501', 1.5, 'x', null]);
  });
});

describe('mssql read-only check covers object and schema level ALTER/CONTROL/TAKE OWNERSHIP (S2)', () => {
  it('queries the extra permissions and schemas', () => {
    for (const p of ['ALTER', 'CONTROL', 'TAKE OWNERSHIP']) expect(MSSQL_WRITABLE_SQL).toContain(`'${p}'`);
    expect(MSSQL_WRITABLE_SQL).toContain("'SCHEMA'");
    expect(MSSQL_WRITABLE_SQL).toContain('sys.schemas');
  });
});

describe('postgres membership flags the file and program roles (S10)', () => {
  it.each([PG_MEMBERSHIP_SQL, PG_CATALOG_SQL])('mentions all three roles', (sql) => {
    for (const r of ['pg_execute_server_program', 'pg_write_server_files', 'pg_read_server_files']) {
      expect(sql).toContain(r);
    }
  });
});

describe('postgres cursor protocol (S3)', () => {
  it('a server that returns more rows than FETCH FORWARD n destroys the connection and fails', async () => {
    let destroyed = false;
    const client: PgClientLike = {
      query: async (qq) => {
        if ((typeof qq === 'string' ? qq : qq.text).startsWith('FETCH')) {
          return { rows: Array.from({ length: 5000 }, (_, i) => [i]), fields: [{ name: 'a' }] };
        }
        return { rows: [], fields: [] };
      },
      release(d) {
        destroyed = d === true;
      },
    };
    const c = createPgConnector({ connect: async () => client, end: async () => undefined });
    await expect(c.execute(q, { timeoutMs: 1000, maxRows: 10 })).rejects.toMatchObject({ code: 'query_failed' });
    expect(destroyed).toBe(true);
  });
});

describe('postgres connect retry is limited to transient failures (S4)', () => {
  const code = (c: string) => Object.assign(new Error('x'), { code: c });
  it.each(['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', '08006', '57P01'])('retries %s', (c) => {
    expect(isRetryableConnectError(code(c))).toBe(true);
  });
  it.each(['SELF_SIGNED_CERT_IN_CHAIN', 'CERT_HAS_EXPIRED', '53300', '57P03', 'ENOTFOUND'])('does not retry %s', (c) => {
    expect(isRetryableConnectError(code(c))).toBe(false);
  });
  it('does not retry pg pool-queue timeouts', () => {
    expect(isRetryableConnectError(new Error('timeout exceeded when trying to connect'))).toBe(false);
  });
  const run = async (err: unknown): Promise<number> => {
    let connects = 0;
    const pool: PgPoolLike = {
      connect: async () => {
        connects += 1;
        throw err;
      },
      end: async () => undefined,
    };
    const c = createPgConnector(pool, { sleep: async () => undefined, random: () => 0 });
    await expect(c.execute(q, opts)).rejects.toBeTruthy();
    return connects;
  };
  it('connects once for a TLS certificate failure, 53300, 57P03 and a queue timeout', async () => {
    expect(await run(code('SELF_SIGNED_CERT_IN_CHAIN'))).toBe(1);
    expect(await run(code('53300'))).toBe(1);
    expect(await run(code('57P03'))).toBe(1);
    expect(await run(new Error('timeout exceeded when trying to connect'))).toBe(1);
  });
  it('retries once for 08006 and 57P01', async () => {
    expect(await run(code('08006'))).toBe(2);
    expect(await run(code('57P01'))).toBe(2);
  });
});

describe('postgres probe bounds its own runtime (S6)', () => {
  it('sets a local statement_timeout inside the READ WRITE transaction', async () => {
    const log: string[] = [];
    const s = await openPgSession({
      connect: async () => ({
        query: async (qq) => {
          log.push(typeof qq === 'string' ? qq : qq.text);
          return { rows: [], fields: [] };
        },
        release: () => undefined,
      }),
      end: async () => undefined,
    });
    await s.ddlProbe('noesis_ro_probe_0123abcd');
    const begin = log.indexOf('BEGIN READ WRITE');
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(log.indexOf("SET LOCAL statement_timeout = '3s'")).toBeGreaterThan(begin);
  });
});

describe('numeric strings must be finite (S9)', () => {
  it('rejects a numeric string that overflows to Infinity', () => {
    expect(() => coerceScalar({ type: 'number' }, `1${'0'.repeat(400)}`, 'filters.0.value')).toThrow();
    expect(coerceScalar({ type: 'number' }, '12.5', 'p')).toBe(12.5);
  });
});
