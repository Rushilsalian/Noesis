import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { DatasourceError, withDeadline } from './errors';
import { assertProbeName, type DdlProbeOutcome, type PooledConnector, type Row, type TestSession } from './session';

export interface SnowflakeTarget {
  host: string;
  database: string;
  schema: string;
  warehouse: string;
  user: string;
  role?: string | undefined;
  token: string;
}

function toSnowflakeBindings(parameters: readonly unknown[]): Record<string, { type: string; value: string }> {
  const out: Record<string, { type: string; value: string }> = {};
  parameters.forEach((v, i) => {
    const key = String(i + 1);
    if (typeof v === 'number') {
      out[key] = { type: Number.isInteger(v) ? 'FIXED' : 'REAL', value: String(v) };
    } else if (typeof v === 'boolean') {
      out[key] = { type: 'BOOLEAN', value: v ? 'true' : 'false' };
    } else {
      out[key] = { type: 'TEXT', value: v == null ? '' : String(v) };
    }
  });
  return out;
}

async function execSnowflakeStatement(
  target: SnowflakeTarget,
  q: CompiledQuery,
  maxRows: number,
  timeoutS: number,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<{ status: number; result?: RawResult }> {
  const bindings = toSnowflakeBindings(q.parameters);
  const res = await fetchImpl(`https://${target.host}/api/v2/statements`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${target.token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Snowflake-Authorization-Token-Type': 'PROGRAMMATIC_ACCESS_TOKEN',
    },
    body: JSON.stringify({
      statement: q.sql,
      timeout: Math.max(1, Math.ceil(timeoutS)),
      database: target.database,
      schema: target.schema,
      warehouse: target.warehouse,
      ...(target.role ? { role: target.role } : {}),
      ...(q.parameters.length > 0 ? { bindings } : {}),
    }),
    ...(signal ? { signal } : {}),
  });

  if (!res.ok) {
    return { status: res.status };
  }
  const json = (await res.json()) as {
    resultSetMetaData?: { rowType?: { name?: string }[] };
    data?: unknown[][];
  };
  const columns = (json.resultSetMetaData?.rowType ?? []).map((r, i) => r.name ?? `col_${i}`);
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

export function createSnowflakeConnector(target: SnowflakeTarget, fetchImpl: typeof fetch = fetch): PooledConnector {
  return {
    dialect: 'snowflake',
    execute(q: CompiledQuery, opts: ExecuteOptions): Promise<RawResult> {
      const ac = new AbortController();
      const signal = opts.signal ? AbortSignal.any([ac.signal, opts.signal]) : ac.signal;
      return withDeadline(
        (async () => {
          const res = await execSnowflakeStatement(
            target,
            q,
            opts.maxRows,
            opts.timeoutMs / 1000,
            fetchImpl,
            signal,
          );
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

export async function openSnowflakeSession(
  target: SnowflakeTarget,
  fetchImpl: typeof fetch = fetch,
): Promise<TestSession> {
  return {
    dialect: 'snowflake',
    async serverVersion(): Promise<string | null> {
      const r = await execSnowflakeStatement(
        target,
        { sql: 'SELECT CURRENT_VERSION() AS v', parameters: [] },
        1,
        5,
        fetchImpl,
      );
      if (r.status === 401 || r.status === 403) throw new DatasourceError('datasource_auth_failed');
      const val = r.result?.rows[0]?.[0];
      return val == null ? null : `Snowflake ${String(val)}`;
    },
    async query(sqlText: string): Promise<Row[]> {
      const r = await execSnowflakeStatement(target, { sql: sqlText, parameters: [] }, 100, 5, fetchImpl);
      if (!r.result) throw new DatasourceError('query_failed');
      return r.result.rows.map((vals) => Object.fromEntries(r.result!.columns.map((c, idx) => [c, vals[idx] ?? null])));
    },
    async ddlProbe(tableName: string): Promise<DdlProbeOutcome> {
      assertProbeName(tableName);
      // no-string-sql: allow -- Name validated by assertProbeName (/^noesis_ro_probe_[0-9a-f]{8}$/).
      const probeSql = `CREATE TABLE "${tableName}" (x INT)`;
      const r = await execSnowflakeStatement(target, { sql: probeSql, parameters: [] }, 1, 5, fetchImpl);
      if (r.status === 403 || r.status === 422 || r.status === 401) {
        return { kind: 'denied', code: '42501' };
      }
      if (r.status >= 200 && r.status < 300) return { kind: 'allowed' };
      return { kind: 'error', code: `http_${r.status}` };
    },
    async close(): Promise<void> {},
  };
}
