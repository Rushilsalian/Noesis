import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { DatasourceError, withDeadline } from './errors';
import { assertProbeName, type DdlProbeOutcome, type PooledConnector, type Row, type TestSession } from './session';

export interface ClickHouseTarget {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  tls: boolean;
}

async function execClickHouse(
  target: ClickHouseTarget,
  q: CompiledQuery,
  maxRows: number,
  timeoutS: number,
  enforceReadOnly: boolean,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<{ status: number; result?: RawResult }> {
  const scheme = target.tls ? 'https' : 'http';
  const params = new URLSearchParams({
    database: target.database,
    default_format: 'JSONCompact',
    max_execution_time: String(Math.max(1, Math.ceil(timeoutS))),
    ...(enforceReadOnly ? { readonly: '1' } : {}),
  });
  q.parameters.forEach((v, idx) => {
    params.set(`param_p${idx}`, v == null ? '' : String(v));
  });

  const res = await fetchImpl(`${scheme}://${target.host}:${target.port}/?${params.toString()}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-ClickHouse-User': target.user,
      'X-ClickHouse-Key': target.password,
    },
    body: q.sql,
    ...(signal ? { signal } : {}),
  });

  if (!res.ok) {
    return { status: res.status };
  }
  const json = (await res.json()) as {
    meta?: { name?: string }[];
    data?: unknown[][];
  };
  const columns = (json.meta ?? []).map((m, i) => m.name ?? `col_${i}`);
  const rows = json.data ?? [];
  return {
    status: res.status,
    result: {
      columns,
      rows: rows.slice(0, maxRows),
      truncated: rows.length > maxRows,
    },
  };
}

export function createClickHouseConnector(
  target: ClickHouseTarget,
  fetchImpl: typeof fetch = fetch,
): PooledConnector {
  return {
    dialect: 'clickhouse',
    execute(q: CompiledQuery, opts: ExecuteOptions): Promise<RawResult> {
      const ac = new AbortController();
      const signal = opts.signal ? AbortSignal.any([ac.signal, opts.signal]) : ac.signal;
      return withDeadline(
        (async () => {
          const res = await execClickHouse(target, q, opts.maxRows, opts.timeoutMs / 1000, true, fetchImpl, signal);
          if (res.status === 401 || res.status === 403) throw new DatasourceError('datasource_auth_failed');
          if (!res.result) throw new DatasourceError('query_failed');
          return res.result;
        })(),
        opts.timeoutMs,
        () => ac.abort(),
        opts.signal,
      );
    },
    async close(): Promise<void> {},
  };
}

export async function openClickHouseSession(
  target: ClickHouseTarget,
  fetchImpl: typeof fetch = fetch,
): Promise<TestSession> {
  return {
    dialect: 'clickhouse',
    async serverVersion(): Promise<string | null> {
      const r = await execClickHouse(target, { sql: 'SELECT version() AS v', parameters: [] }, 1, 5, true, fetchImpl);
      if (r.status === 401 || r.status === 403) throw new DatasourceError('datasource_auth_failed');
      const val = r.result?.rows[0]?.[0];
      return val == null ? null : `ClickHouse ${String(val)}`;
    },
    async query(sqlText: string): Promise<Row[]> {
      const r = await execClickHouse(target, { sql: sqlText, parameters: [] }, 100, 5, true, fetchImpl);
      if (!r.result) throw new DatasourceError('query_failed');
      return r.result.rows.map((vals) => Object.fromEntries(r.result!.columns.map((c, idx) => [c, vals[idx] ?? null])));
    },
    async ddlProbe(tableName: string): Promise<DdlProbeOutcome> {
      assertProbeName(tableName);
      // no-string-sql: allow -- Name validated by assertProbeName (/^noesis_ro_probe_[0-9a-f]{8}$/).
      const probeSql = `CREATE TABLE "${tableName}" (x UInt8) ENGINE = Memory`;
      // Probe WITHOUT readonly=1 override so ClickHouse evaluates actual user permissions.
      const r = await execClickHouse(
        target,
        { sql: probeSql, parameters: [] },
        1,
        5,
        false,
        fetchImpl,
      );
      if (r.status === 403 || r.status === 401) {
        return { kind: 'denied', code: '42501' };
      }
      if (r.status >= 200 && r.status < 300) return { kind: 'allowed' };
      return { kind: 'error', code: `http_${r.status}` };
    },
    async close(): Promise<void> {},
  };
}
