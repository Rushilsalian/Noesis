import pg from 'pg';
import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { DatasourceError, mapDriverError, withDeadline } from './errors';
import type { PooledConnector, Row, TestSession, DdlProbeOutcome } from './session';
import { assertProbeName, cleanVersion } from './session';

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

export function buildPgPool(target: PgTarget): PgPoolLike {
  const pool = new pg.Pool({
    host: target.host,
    port: target.port,
    database: target.database,
    user: target.user,
    password: target.password,
    ssl: target.ssl,
    types: utcTypes,
    max: 2,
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

/**
 * Every query, for every Postgres-protocol datasource (including the shared-database demo):
 * `BEGIN READ ONLY` + transaction-local `statement_timeout` via set_config, then ROLLBACK.
 * Nothing relies on session-level state, so Supavisor transaction mode and in-session
 * overrides of the role defaults cannot weaken it.
 */
export function createPgConnector(pool: PgPoolLike): PooledConnector {
  return {
    dialect: 'postgres',
    async execute(q: CompiledQuery, o: ExecuteOptions): Promise<RawResult> {
      let client: PgClientLike;
      try {
        client = await pool.connect();
      } catch (e) {
        throw mapDriverError('postgres', e);
      }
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
            const r = await client.query({ text: q.sql, values: [...q.parameters], rowMode: 'array' });
            await client.query('ROLLBACK');
            return r;
          })(),
          o.timeoutMs + DEADLINE_SLACK_MS,
          () => release(true),
          o.signal,
        );
        const all = result.rows as unknown[][];
        const truncated = all.length > o.maxRows;
        release(false);
        return {
          columns: result.fields.map((f) => f.name),
          rows: truncated ? all.slice(0, o.maxRows) : all,
          truncated,
        };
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
        await client.query("select set_config('statement_timeout', '5000', true)");
        await client.query("select set_config('TimeZone', 'UTC', true)");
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
      try {
        await client.query('BEGIN');
        await client.query("SET LOCAL lock_timeout = '1s'");
        // Name validated against /^noesis_ro_probe_[0-9a-f]{8}$/ above; no user input.
        await client.query(`CREATE TABLE ${tableName} (x int)`);
        await client.query('ROLLBACK');
        return { kind: 'allowed' };
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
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
export function demoTargetFromUrl(raw: string): PgTarget {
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
    // The Supabase pooler presents a Supabase-signed chain; this is our own infrastructure.
    ssl: { rejectUnauthorized: false },
  };
}
