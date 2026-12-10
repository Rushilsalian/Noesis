import net, { isIP } from 'node:net';
import sql from 'mssql';
import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { DatasourceError, mapDriverError, withDeadline } from './errors';
import { RowBudget } from './limits';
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
  /**
   * Re-runs the SSRF guard for a connection hop and returns the IP to connect to. Defaults to the
   * pinned `host`; production wires `resolvePinnedHost(serverName)`.
   */
  revalidate?: () => Promise<string>;
}

/**
 * tedious follows server routing redirects (and reconnects) with its own DNS lookup, which would
 * bypass the SSRF guard. This connector is used for EVERY hop: it refuses any host other than
 * the pinned one, re-validates, and connects with net.connect to the validated IP.
 */
export function createPinnedConnector(t: MssqlTarget) {
  return async (opts: { host: string; port: number }, _lookup?: unknown, signal?: AbortSignal): Promise<net.Socket> => {
    if (opts.host !== t.host) throw new DatasourceError('blocked_host');
    const address = t.revalidate ? await t.revalidate() : t.host;
    return new Promise<net.Socket>((resolve, reject) => {
      const socket = net.connect({ host: address, port: opts.port });
      const onAbort = () => socket.destroy(new Error('aborted'));
      signal?.addEventListener('abort', onAbort, { once: true });
      socket.once('connect', () => {
        signal?.removeEventListener('abort', onAbort);
        socket.removeAllListeners('error');
        resolve(socket);
      });
      socket.once('error', (e) => {
        signal?.removeEventListener('abort', onAbort);
        reject(e);
      });
    });
  };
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
      connector: createPinnedConnector(t) as unknown as () => Promise<net.Socket>,
      trustServerCertificate: t.trustServerCertificate,
      ...(isIP(t.serverName) ? {} : { serverName: t.serverName }),
    },
  });
  pool.on('error', () => undefined);
  return pool;
}

/** In arrayRowMode (mssql v12) column metadata is an array of { index, name }; older shapes are keyed by name. */
export function columnNames(meta: unknown): string[] {
  if (Array.isArray(meta)) {
    return [...(meta as { index: number; name: string }[])].sort((a, b) => a.index - b.index).map((c) => c.name);
  }
  if (meta && typeof meta === 'object') {
    return Object.entries(meta as Record<string, { index: number }>)
      .sort((a, b) => a[1].index - b[1].index)
      .map(([name]) => name);
  }
  return [];
}

function toColumnsAndRows(recordset: unknown): { columns: string[]; rows: unknown[][] } {
  if (!recordset || typeof recordset !== 'object') return { columns: [], rows: [] };
  const rs = recordset as unknown as { columns?: unknown } & unknown[][];
  return { columns: columnNames(rs.columns), rows: Array.from(rs as unknown as unknown[][]) };
}

/**
 * Streams a request and cancels it as soon as maxRows + 1 rows or the byte budget is reached,
 * so a server that ignores TOP/LIMIT cannot make us buffer unbounded data.
 */
export function streamRequest(req: sql.Request, text: string, maxRows: number): Promise<RawResult> {
  req.arrayRowMode = true;
  req.stream = true;
  const budget = new RowBudget(maxRows);
  let columns: string[] = [];
  let stopped = false;
  return new Promise<RawResult>((resolve, reject) => {
    const finish = () => resolve({ columns, rows: budget.rows, truncated: budget.truncated });
    req.on('recordset', (cols: unknown) => {
      if (columns.length === 0) columns = columnNames(cols);
    });
    req.on('row', (row: unknown[]) => {
      if (stopped) return;
      if (!budget.push(row)) {
        stopped = true;
        req.cancel();
      }
    });
    req.on('error', (e: unknown) => (stopped ? finish() : reject(e)));
    req.on('done', finish);
    req.query(text);
  });
}

/**
 * SQL Server has no session-level read-only mode, so every statement Noesis sends runs inside a
 * transaction that is opened and rolled back IN THE SAME BATCH: even when the login can write (an
 * admin-accepted datasource), nothing a query does to data or schema is persisted.
 *
 * - XACT_ABORT ON: any error, and the attention SQL Server receives when we cancel (deadline, abort
 *   signal, row cap), rolls the whole transaction back server-side.
 * - The batch runs on a plain pool request, so the driver returns the connection to the pool itself
 *   once the request settles, including after a cancel. A client-side Transaction object would have
 *   to be rolled back after cancel(), which the driver refuses while the request is still in flight
 *   (EREQINPROG), leaking the connection with an open transaction.
 * - The trailing ROLLBACK is guarded so a batch already rolled back by XACT_ABORT does not raise 3903.
 *
 * Only data and schema changes are undone: side effects outside the transaction (xp_cmdshell, mail,
 * linked servers) are not. That is safe because Noesis only sends SQL produced by its own compiler
 * plus fixed catalog queries, never user-written SQL; raw-SQL datasets must keep refusing
 * write-capable logins.
 */
export function rolledBackBatch(statement: string): string {
  return `SET NOCOUNT ON; SET XACT_ABORT ON; BEGIN TRANSACTION;\n${statement}\n;IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;`;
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
      q.parameters.forEach((v, i) => req.input(String(i + 1), v));
      try {
        return await withDeadline(
          streamRequest(req, rolledBackBatch(q.sql), o.maxRows),
          o.timeoutMs + DEADLINE_SLACK_MS,
          () => req.cancel(),
          o.signal,
        );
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
        const res = await withDeadline(req.query(rolledBackBatch(text)), 5_000, () => req.cancel());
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
        await new sql.Request(tx).batch('SET LOCK_TIMEOUT 1000');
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

