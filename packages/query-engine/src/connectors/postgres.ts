import { isIP } from 'node:net';
import pg from 'pg';
import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { DatasourceError, mapDriverError, withDeadline } from './errors';
import type { PooledConnector, Row, TestSession, DdlProbeOutcome } from './session';
import { assertProbeName, cleanVersion } from './session';
import { FETCH_BATCH_ROWS, RowBudget } from './limits';

export interface PgTarget {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: pg.ConnectionConfig['ssl'];
}

/** Minimal surface of a pg client so the statement sequence is testable with a fake. */
export interface PgClientLike {
  query(
    q: string | { text: string; values?: unknown[]; rowMode?: 'array' },
    values?: unknown[],
  ): Promise<{ rows: unknown[]; fields: { name: string }[] }>;
  release(destroy?: boolean): void;
}

export interface PgPoolLike {
  connect(): Promise<PgClientLike>;
  end(): Promise<void>;
}

export const DEADLINE_SLACK_MS = 2000;
const CURSOR = 'noesis_cur';

const OID_DATE = 1082;
const OID_TIMESTAMP = 1114;

/**
 * Type parsers: `date` stays a 'YYYY-MM-DD' string; `timestamp` (no zone) is read as UTC;
 * `timestamptz` keeps pg's default (an exact instant as a Date). Never uses the host zone.
 */
export function parsePgTimestampUtc(s: string): Date {
  return new Date(`${s.replace(' ', 'T')}Z`);
}
export const utcTypes = {
  getTypeParser(oid: number, format?: 'text' | 'binary') {
    if (oid === OID_DATE) return (s: string) => s;
    if (oid === OID_TIMESTAMP) return parsePgTimestampUtc;
    return pg.types.getTypeParser(oid, format as 'text');
  },
};

export interface PgPoolOptions {
  /** Max connections per instance (default 2; the demo uses 1 because its role has connection limit 3). */
  max?: number;
}

export function buildPgPool(target: PgTarget, opts: PgPoolOptions = {}): PgPoolLike {
  const pool = new pg.Pool({
    host: target.host,
    port: target.port,
    database: target.database,
    user: target.user,
    password: target.password,
    ssl: target.ssl,
    types: utcTypes,
    max: opts.max ?? 2,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });
  pool.on('error', () => undefined);
  return {
    async connect() {
      const c = await pool.connect();
      return {
        query: (q, values) =>
          (values === undefined
            ? c.query(q as pg.QueryConfig)
            : c.query(q as string, values)) as unknown as Promise<{ rows: unknown[]; fields: { name: string }[] }>,
        release: (destroy) => c.release(destroy === true ? true : undefined),
      };
    },
    end: () => pool.end(),
  };
}

export interface PgConnectorOptions {
  /** Test seams. */
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  now?: () => number;
}

const RETRY_BACKOFF_MIN_MS = 50;
const RETRY_BACKOFF_JITTER_MS = 150;
/** A retry is only attempted if at least this much of the query deadline is left afterwards. */
const RETRY_MIN_REMAINING_MS = 1_000;

const RETRYABLE_CONNECT_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', '08006', '57P01']);

/**
 * Only transient connect failures are retried: reset, refused, timed out, and 08006/57P01.
 * TLS certificate errors, pg's pool-queue timeout, 53300 (too many connections) and 57P03
 * (starting up) are deterministic or load-related and are never retried.
 */
/** Internal carrier so the retry decision sees the raw driver error; never escapes this module. */
class AcquireFailure {
  constructor(
    readonly mapped: DatasourceError,
    readonly raw: unknown,
  ) {}
}

export function isRetryableConnectError(e: unknown): boolean {
  const code = typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined;
  return typeof code === 'string' && RETRYABLE_CONNECT_CODES.has(code);
}

/**
 * Acquires a client, queueing behind the pool's max when busy, bounded by `budgetMs`.
 * A connection-establishment failure (unreachable/timeout while connecting) is retried once
 * after a short jittered backoff, if the deadline allows. Auth failures are never retried.
 * Query errors never reach this function, so mid-query failures are never retried.
 */
async function acquireClient(
  pool: PgPoolLike,
  budgetMs: number,
  signal: AbortSignal | undefined,
  opt: PgConnectorOptions,
): Promise<PgClientLike> {
  const now = opt.now ?? Date.now;
  const sleep = opt.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const random = opt.random ?? Math.random;
  const start = now();
  const attempt = async (): Promise<PgClientLike> => {
    const remaining = Math.max(1, budgetMs - (now() - start));
    const pending = pool.connect();
    try {
      return await withDeadline(
        pending,
        remaining,
        () => {
          // A late connection must go back (destroyed) instead of leaking a pool slot.
          pending.then((c) => c.release(true), () => undefined);
        },
        signal,
      );
    } catch (e) {
      throw new AcquireFailure(mapDriverError('postgres', e), e);
    }
  };
  try {
    return await attempt();
  } catch (f) {
    if (!(f instanceof AcquireFailure)) throw f;
    const mapped = f.mapped;
    if (mapped.code !== 'datasource_unreachable' || signal?.aborted || !isRetryableConnectError(f.raw)) throw mapped;
    const backoff = RETRY_BACKOFF_MIN_MS + Math.floor(random() * RETRY_BACKOFF_JITTER_MS);
    if (budgetMs - (now() - start) - backoff < RETRY_MIN_REMAINING_MS) throw mapped;
    await sleep(backoff);
    try {
      return await attempt();
    } catch (g) {
      throw g instanceof AcquireFailure ? g.mapped : g;
    }
  }
}

/**
 * Every query, for every Postgres-protocol datasource (including the shared-database demo):
 * `BEGIN READ ONLY` + transaction-local `statement_timeout` via set_config, then ROLLBACK.
 * Nothing relies on session-level state, so Supavisor transaction mode and in-session
 * overrides of the role defaults cannot weaken it.
 */
export function createPgConnector(pool: PgPoolLike, opt: PgConnectorOptions = {}): PooledConnector {
  return {
    dialect: 'postgres',
    async execute(q: CompiledQuery, o: ExecuteOptions): Promise<RawResult> {
      // Queueing behind a busy pool counts against the same deadline as the query itself.
      const client = await acquireClient(pool, o.timeoutMs + DEADLINE_SLACK_MS, o.signal, opt);
      let released = false;
      const release = (destroy: boolean) => {
        if (released) return;
        released = true;
        client.release(destroy);
      };
      try {
        const result = await withDeadline(
          (async () => {
            await client.query('BEGIN READ ONLY');
            await client.query('select set_config($1, $2, true)', ['statement_timeout', String(o.timeoutMs)]);
            await client.query("select set_config('TimeZone', 'UTC', true)");
            // Rows are read through a server-side cursor in small batches, so a server that
            // ignores LIMIT can never make us buffer more than maxRows + 1 rows / the byte budget.
            // The cursor is declared on the already-compiled statement; values stay bound ($n).
            // no-string-sql: allow -- q.sql is Kysely-compiled (identifiers allow-listed, values bound as $n); CURSOR is a constant
            await client.query(`DECLARE ${CURSOR} NO SCROLL CURSOR FOR ${q.sql}`, [...q.parameters]);
            const budget = new RowBudget(o.maxRows);
            let names: string[] = [];
            for (;;) {
              const n = Math.min(FETCH_BATCH_ROWS, o.maxRows + 1 - budget.rows.length);
              // no-string-sql: allow -- n is a bounded integer from Math.min; CURSOR is a constant
              // rowMode 'array' keeps columns that share a name (a.id, b.id) distinct and in order.
              const r = await client.query({ text: `FETCH FORWARD ${n} FROM ${CURSOR}`, rowMode: 'array' });
              // A server that ignores FETCH FORWARD n is a protocol violation: never buffer it.
              if (r.rows.length > n) throw new DatasourceError('query_failed');
              if (names.length === 0) names = r.fields.map((f) => f.name);
              let more = true;
              for (const row of r.rows as unknown[][]) {
                if (!budget.push(row)) {
                  more = false;
                  break;
                }
              }
              if (!more || r.rows.length < n) break;
            }
            await client.query('ROLLBACK');
            return { names, budget };
          })(),
          o.timeoutMs + DEADLINE_SLACK_MS,
          () => release(true),
          o.signal,
        );
        release(false);
        return { columns: result.names, rows: result.budget.rows, truncated: result.budget.truncated };
      } catch (e) {
        release(true);
        throw mapDriverError('postgres', e);
      }
    },
    close: () => pool.end(),
  };
}

export async function openPgSession(pool: PgPoolLike): Promise<TestSession> {
  let client: PgClientLike;
  try {
    client = await pool.connect();
  } catch (e) {
    await pool.end().catch(() => undefined);
    throw mapDriverError('postgres', e);
  }
  const session: TestSession = {
    dialect: 'postgres',
    async serverVersion() {
      const r = await session.query('select version() as v');
      return cleanVersion(r[0]?.v);
    },
    async query(sql, params) {
      try {
        await client.query('BEGIN READ ONLY');
        await client.query("select set_config('statement_timeout', '5000', true), set_config('TimeZone', 'UTC', true)");
        const r = await client.query({ text: sql, values: [...(params ?? [])], rowMode: 'array' });
        await client.query('ROLLBACK');
        const names = r.fields.map((f) => f.name);
        return (r.rows as unknown[][]).map((row) => {
          const o: Row = {};
          names.forEach((n, i) => {
            o[n] = row[i];
          });
          return o;
        });
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw mapDriverError('postgres', e);
      }
    },
    async ddlProbe(tableName): Promise<DdlProbeOutcome> {
      assertProbeName(tableName);
      let created = false;
      try {
        // Explicit READ WRITE: a role default of default_transaction_read_only=on would otherwise
        // fail the CREATE with 25006 and hide the real privilege. We test the privilege itself;
        // a session can override the default, so the default is not proof of read-only.
        await client.query('BEGIN READ WRITE');
        await client.query("SET LOCAL lock_timeout = '1s'");
        await client.query("SET LOCAL statement_timeout = '3s'");
        // Name validated against /^noesis_ro_probe_[0-9a-f]{8}$/ above; no user input.
        await client.query(`CREATE TABLE ${tableName} (x int)`);
        created = true;
        await client.query('ROLLBACK');
        return { kind: 'allowed' };
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
        // The CREATE succeeded: that is the finding, even if the ROLLBACK itself failed.
        if (created) return { kind: 'allowed' };
        const code = typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined;
        if (code === '42501') return { kind: 'denied', code };
        return { kind: 'error', code: typeof code === 'string' ? code : null };
      }
    },
    async close() {
      client.release(true);
      await pool.end().catch(() => undefined);
    },
  };
  return session;
}

/** Demo target from `NOESIS_DEMO_DATABASE_URL` (Supavisor transaction-mode URL, role noesis_demo_reader). */
export function demoTargetFromUrl(raw: string, caPem: string | undefined): PgTarget {
  // Fail closed: the demo connection always verifies the server certificate against our CA.
  // Env vars often carry PEM with escaped newlines; normalise them.
  const ca = caPem?.replace(/\\n/g, '\n');
  if (!ca || !ca.includes('BEGIN CERTIFICATE')) throw new DatasourceError('internal');
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new DatasourceError('internal');
  }
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') throw new DatasourceError('internal');
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 5432,
    database: decodeURIComponent(u.pathname.replace(/^\//, '')) || 'postgres',
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    // Verified against NOESIS_DEMO_DATABASE_CA_PEM. pg negotiates SCRAM-SHA-256-PLUS (channel
    // binding) automatically when the server offers it; pg 8.23 has no option to require it.
    ssl: { ca, rejectUnauthorized: true, ...(isIP(u.hostname) ? {} : { servername: u.hostname }) },
  };
}
