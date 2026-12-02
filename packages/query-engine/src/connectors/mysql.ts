import mysql from 'mysql2/promise';
import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { mapDriverError, withDeadline } from './errors';
import type { DdlProbeOutcome, PooledConnector, Row, TestSession } from './session';
import { cleanVersion } from './session';
import { DEADLINE_SLACK_MS } from './postgres';

export interface MysqlTarget {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: { servername?: string; rejectUnauthorized: boolean; ca?: string };
}

export function buildMysqlPool(t: MysqlTarget): mysql.Pool {
  const pool = mysql.createPool({
    host: t.host,
    port: t.port,
    database: t.database,
    user: t.user,
    password: t.password,
    ssl: t.ssl,
    connectTimeout: 5_000,
    connectionLimit: 2,
    maxIdle: 2,
    idleTimeout: 10_000,
    supportBigNumbers: true,
    bigNumberStrings: false,
    timezone: 'Z',
    multipleStatements: false,
  });
  pool.on('connection', () => undefined);
  return pool;
}

export function createMysqlConnector(pool: mysql.Pool): PooledConnector {
  return {
    dialect: 'mysql',
    async execute(q: CompiledQuery, o: ExecuteOptions): Promise<RawResult> {
      let conn: mysql.PoolConnection;
      try {
        conn = await pool.getConnection();
      } catch (e) {
        throw mapDriverError('mysql', e);
      }
      let done = false;
      const finish = (destroy: boolean) => {
        if (done) return;
        done = true;
        if (destroy) conn.destroy();
        else conn.release();
      };
      try {
        const out = await withDeadline(
          (async () => {
            await conn.execute('SET SESSION max_execution_time = ?', [o.timeoutMs]);
            await conn.execute('SET SESSION time_zone = ?', ['+00:00']);
            await conn.query('START TRANSACTION READ ONLY');
            const [rows, fields] = await conn.execute({
              sql: q.sql,
              values: q.parameters.map((v) => (v === undefined ? null : v)) as never,
              rowsAsArray: true,
            });
            await conn.query('ROLLBACK');
            return { rows: rows as unknown as unknown[][], fields: fields as unknown as { name: string }[] };
          })(),
          o.timeoutMs + DEADLINE_SLACK_MS,
          () => finish(true),
          o.signal,
        );
        const truncated = out.rows.length > o.maxRows;
        finish(false);
        return {
          columns: out.fields.map((f) => f.name),
          rows: truncated ? out.rows.slice(0, o.maxRows) : out.rows,
          truncated,
        };
      } catch (e) {
        finish(true);
        throw mapDriverError('mysql', e);
      }
    },
    close: () => pool.end(),
  };
}

export async function openMysqlSession(pool: mysql.Pool): Promise<TestSession> {
  let conn: mysql.PoolConnection;
  try {
    conn = await pool.getConnection();
  } catch (e) {
    await pool.end().catch(() => undefined);
    throw mapDriverError('mysql', e);
  }
  const session: TestSession = {
    dialect: 'mysql',
    async serverVersion() {
      const r = await session.query('select version() as v');
      return cleanVersion(r[0]?.v);
    },
    async query(sql, params) {
      try {
        await conn.execute('SET SESSION max_execution_time = ?', [5000]);
        await conn.execute('SET SESSION time_zone = ?', ['+00:00']);
        // SHOW statements are not supported by the prepared protocol; they take no parameters.
        const useQuery = /^\s*show\s/i.test(sql);
        const [rows] = useQuery
          ? await conn.query(sql)
          : await conn.execute(sql, (params ?? []) as never);
        return rows as unknown as Row[];
      } catch (e) {
        throw mapDriverError('mysql', e);
      }
    },
    // MySQL DDL auto-commits; no probe is possible (spec section 4).
    ddlProbe: async (): Promise<DdlProbeOutcome> => ({ kind: 'error', code: null }),
    async close() {
      conn.destroy();
      await pool.end().catch(() => undefined);
    },
  };
  return session;
}
