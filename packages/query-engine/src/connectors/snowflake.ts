import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { DatasourceError, withDeadline } from './errors';
import { RowBudget } from './limits';
import {
  assertProbeName,
  type DdlProbeOutcome,
  type PooledConnector,
  type Row,
  type TestSession,
} from './session';

export interface SnowflakeTarget {
  host: string;
  database: string;
  schema: string;
  warehouse: string;
  user: string;
  role?: string | undefined;
  token: string;
}

function toSnowflakeBindings(
  parameters: readonly unknown[],
): Record<string, { type: string; value: string }> {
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

/**
 * Overall deadline for each connection-test call (statements themselves time out after 5 s on Snowflake), so a
 * server that trickles bytes cannot hold the test open until the function is killed. An abort fails closed: the
 * read-only check then reports `check_failed`, never read-only.
 */
const SESSION_CALL_MS = 10_000;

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
    redirect: 'error',
    ...(signal ? { signal } : {}),
  });

  if (res.status >= 300 && res.status < 400) throw new DatasourceError('query_failed');
  if (!res.ok) {
    return { status: res.status };
  }
  // 202 means the statement is still running asynchronously; this connector never polls, so it is a failure.
  if (res.status === 202) throw new DatasourceError('query_failed');
  const json = (await res.json()) as SnowflakeStatementBody;
  const columns = (json.resultSetMetaData?.rowType ?? []).map((r, i) => r.name ?? `col_${i}`);
  const budget = new RowBudget(maxRows);
  let more = pushRows(budget, json.data);
  // Large results come back in partitions; partition 0 is inline and the rest are fetched in order (through the
  // caller's fetch, which is pinned to the checked address) until the row or byte budget is hit. The caller's
  // deadline aborts `signal`.
  const info = json.resultSetMetaData?.partitionInfo;
  const partitions = Array.isArray(info) ? info.length : 1;
  if (more && partitions > 1) {
    const handle = json.statementHandle;
    if (typeof handle !== 'string' || !HANDLE_RE.test(handle))
      throw new DatasourceError('query_failed');
    for (let n = 1; n < partitions && more; n += 1) {
      if (signal?.aborted) throw new DatasourceError('query_timeout');
      if (n >= MAX_PARTITIONS) {
        budget.truncated = true;
        break;
      }
      const part = await fetchImpl(
        `https://${target.host}/api/v2/statements/${handle}?partition=${n}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${target.token}`,
            Accept: 'application/json',
            'X-Snowflake-Authorization-Token-Type': 'PROGRAMMATIC_ACCESS_TOKEN',
          },
          redirect: 'error',
          ...(signal ? { signal } : {}),
        },
      );
      if (part.status === 401 || part.status === 403)
        throw new DatasourceError('datasource_auth_failed');
      if (part.status !== 200) throw new DatasourceError('query_failed');
      const body = (await part.json()) as SnowflakeStatementBody;
      more = pushRows(budget, body.data);
    }
  }
  return {
    status: res.status,
    result: { columns, rows: budget.rows, truncated: budget.truncated },
  };
}

/** Statement handles are UUIDs; anything else never reaches a URL. */
const HANDLE_RE = /^[A-Za-z0-9-]{1,128}$/;
/** Hard ceiling on partitions read (over it the result is reported truncated). */
export const MAX_PARTITIONS = 1_000;

interface SnowflakeStatementBody {
  statementHandle?: string;
  resultSetMetaData?: { rowType?: { name?: string }[]; partitionInfo?: unknown[] };
  data?: unknown[][];
}

/** Returns false once the budget is exhausted (the caller stops reading further partitions). */
function pushRows(budget: RowBudget, data: unknown[][] | undefined): boolean {
  for (const row of data ?? []) {
    if (!budget.push(row)) return false;
  }
  return true;
}

export function createSnowflakeConnector(
  target: SnowflakeTarget,
  fetchImpl: typeof fetch = fetch,
): PooledConnector {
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
          if (res.status === 401 || res.status === 403)
            throw new DatasourceError('datasource_auth_failed');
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
        AbortSignal.timeout(SESSION_CALL_MS),
      );
      if (r.status === 401 || r.status === 403) throw new DatasourceError('datasource_auth_failed');
      const val = r.result?.rows[0]?.[0];
      return val == null ? null : `Snowflake ${String(val)}`;
    },
    async query(sqlText: string): Promise<Row[]> {
      const r = await execSnowflakeStatement(
        target,
        { sql: sqlText, parameters: [] },
        100,
        5,
        fetchImpl,
        AbortSignal.timeout(SESSION_CALL_MS),
      );
      if (!r.result) throw new DatasourceError('query_failed');
      return r.result.rows.map((vals) =>
        Object.fromEntries(r.result!.columns.map((c, idx) => [c, vals[idx] ?? null])),
      );
    },
    async ddlProbe(tableName: string): Promise<DdlProbeOutcome> {
      assertProbeName(tableName);
      // no-string-sql: allow -- Name validated by assertProbeName (/^noesis_ro_probe_[0-9a-f]{8}$/).
      const probeSql = `CREATE TABLE "${tableName}" (x INT)`;
      const r = await execSnowflakeStatement(
        target,
        { sql: probeSql, parameters: [] },
        1,
        5,
        fetchImpl,
        AbortSignal.timeout(SESSION_CALL_MS),
      );
      if (r.status === 403 || r.status === 422 || r.status === 401) {
        return { kind: 'denied', code: '42501' };
      }
      if (r.status >= 200 && r.status < 300) return { kind: 'allowed' };
      return { kind: 'error', code: `http_${r.status}` };
    },
    async close(): Promise<void> {},
  };
}
