import { isIP } from 'node:net';
import sql from 'mssql';
import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { mapDriverError, withDeadline } from './errors';
import type { DdlProbeOutcome, PooledConnector, Row, TestSession } from './session';
import { assertProbeName, cleanVersion } from './session';
import { DEADLINE_SLACK_MS } from './postgres';

export interface MssqlTarget {
  /** Pinned resolved IP. */
  host: string;
  /** Original hostname, used for TLS SNI/verification. */
  serverName: string;
  port: number;
  database: string;
  user: string;
  password: string;
  trustServerCertificate: boolean;
}

function buildPool(t: MssqlTarget): sql.ConnectionPool {
  const pool = new sql.ConnectionPool({
    server: t.host,
    port: t.port,
    database: t.database,
    user: t.user,
    password: t.password,
    connectionTimeout: 5_000,
    requestTimeout: 30_000,
    arrayRowMode: true,
    pool: { max: 2, min: 0, idleTimeoutMillis: 10_000 },
    options: {
      encrypt: true,
      useUTC: true,
      trustServerCertificate: t.trustServerCertificate,
      ...(isIP(t.serverName) ? {} : { serverName: t.serverName }),
    },
  });
  pool.on('error', () => undefined);
  return pool;
}

function toColumnsAndRows(recordset: unknown): { columns: string[]; rows: unknown[][] } {
  if (!recordset || typeof recordset !== 'object') return { columns: [], rows: [] };
  // In arrayRowMode (mssql v12) `columns` is an array of { index, name }; older shapes are keyed by name.
  const rs = recordset as unknown as {
    columns?: { index: number; name: string }[] | Record<string, { index: number }>;
  } & unknown[][];
  const meta = rs.columns ?? [];
  const columns = Array.isArray(meta)
    ? [...meta].sort((a, b) => a.index - b.index).map((c) => c.name)
    : Object.entries(meta)
        .sort((a, b) => a[1].index - b[1].index)
        .map(([name]) => name);
  return { columns, rows: Array.from(rs as unknown as unknown[][]) };
}

export function createMssqlConnector(t: MssqlTarget): PooledConnector {
  const pool = buildPool(t);
  let connecting: Promise<sql.ConnectionPool> | null = null;
  const ensure = (): Promise<sql.ConnectionPool> => {
    connecting ??= pool.connect().catch((e: unknown) => {
      connecting = null;
      throw mapDriverError('mssql', e);
    });
    return connecting;
  };
  return {
    dialect: 'mssql',
    async execute(q: CompiledQuery, o: ExecuteOptions): Promise<RawResult> {
      const p = await ensure();
      const req = p.request();
      req.arrayRowMode = true;
      q.parameters.forEach((v, i) => req.input(String(i + 1), v));
      try {
        const res = await withDeadline(req.query(q.sql), o.timeoutMs + DEADLINE_SLACK_MS, () => req.cancel(), o.signal);
        const { columns, rows } = toColumnsAndRows(res.recordset);
        const truncated = rows.length > o.maxRows;
        return { columns, rows: truncated ? rows.slice(0, o.maxRows) : rows, truncated };
      } catch (e) {
        throw mapDriverError('mssql', e);
      }
    },
    async close() {
      connecting = null;
      await pool.close().catch(() => undefined);
    },
  };
}

export async function openMssqlSession(t: MssqlTarget): Promise<TestSession> {
  const pool = buildPool(t);
  try {
    await pool.connect();
  } catch (e) {
    await pool.close().catch(() => undefined);
    throw mapDriverError('mssql', e);
  }
  const session: TestSession = {
    dialect: 'mssql',
    async serverVersion() {
      const r = await session.query('select @@VERSION as v');
      return cleanVersion(r[0]?.v);
    },
    async query(text, params) {
      const req = pool.request();
      req.arrayRowMode = true;
      (params ?? []).forEach((v, i) => req.input(String(i + 1), v));
      try {
        const res = await withDeadline(req.query(text), 5_000, () => req.cancel());
        const { columns, rows } = toColumnsAndRows(res.recordset);
        return rows.map((row) => {
          const o: Row = {};
          columns.forEach((n, i) => {
            o[n] = row[i];
          });
          return o;
        });
      } catch (e) {
        throw mapDriverError('mssql', e);
      }
    },
    async ddlProbe(tableName): Promise<DdlProbeOutcome> {
      assertProbeName(tableName);
      const tx = new sql.Transaction(pool);
      try {
        await tx.begin();
      } catch {
        return { kind: 'error', code: null };
      }
      try {
        // Name validated against /^noesis_ro_probe_[0-9a-f]{8}$/ above; no user input.
        await new sql.Request(tx).batch(`CREATE TABLE ${tableName} (x int)`);
        await tx.rollback().catch(() => undefined);
        return { kind: 'allowed' };
      } catch (e) {
        await tx.rollback().catch(() => undefined);
        const num = typeof e === 'object' && e !== null ? (e as { number?: unknown }).number : undefined;
        if (num === 262 || num === 229) return { kind: 'denied', code: String(num) };
        return { kind: 'error', code: typeof num === 'number' ? String(num) : null };
      }
    },
    async close() {
      await pool.close().catch(() => undefined);
    },
  };
  return session;
}

