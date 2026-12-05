import { createSign } from 'node:crypto';
import type { CompiledQuery, ExecuteOptions, RawResult } from '../types';
import { DatasourceError, withDeadline } from './errors';
import { assertProbeName, type DdlProbeOutcome, type PooledConnector, type Row, type TestSession } from './session';

export interface BigQueryTarget {
  projectId: string;
  dataset: string;
  location?: string | undefined;
  clientEmail: string;
  privateKey: string;
}

/** Parses GCP Service Account JSON secret strictly without exposing key material. */
export function parseBigQueryCredentials(rawJson: string): { clientEmail: string; privateKey: string } {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    throw new DatasourceError('datasource_auth_failed');
  }
  const clientEmail = typeof obj.client_email === 'string' ? obj.client_email.trim() : '';
  const privateKey = typeof obj.private_key === 'string' ? obj.private_key.trim() : '';
  if (!clientEmail || !privateKey || !privateKey.includes('BEGIN')) {
    throw new DatasourceError('datasource_auth_failed');
  }
  return { clientEmail, privateKey };
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function buildJwtAssertion(clientEmail: string, privateKey: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/bigquery.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  const sig = signer.sign(privateKey).toString('base64url');
  return `${header}.${payload}.${sig}`;
}

async function fetchGoogleAccessToken(
  target: BigQueryTarget,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<string> {
  const assertion = buildJwtAssertion(target.clientEmail, target.privateKey);
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    ...(signal ? { signal } : {}),
  });
  if (res.status === 400 || res.status === 401 || res.status === 403) {
    throw new DatasourceError('datasource_auth_failed');
  }
  if (!res.ok) throw new DatasourceError('datasource_unreachable');
  const data = (await res.json()) as Record<string, unknown>;
  if (typeof data.access_token !== 'string' || !data.access_token) {
    throw new DatasourceError('datasource_auth_failed');
  }
  return data.access_token;
}

function toBigQueryParam(name: string, value: unknown): Record<string, unknown> {
  if (typeof value === 'number') {
    const type = Number.isInteger(value) ? 'INT64' : 'FLOAT64';
    return { name, parameterType: { type }, parameterValue: { value: String(value) } };
  }
  if (typeof value === 'boolean') {
    return { name, parameterType: { type: 'BOOL' }, parameterValue: { value: value ? 'true' : 'false' } };
  }
  return { name, parameterType: { type: 'STRING' }, parameterValue: { value: value == null ? '' : String(value) } };
}

async function runBigQueryRequest(
  target: BigQueryTarget,
  token: string,
  q: CompiledQuery,
  maxRows: number,
  timeoutMs: number,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<RawResult> {
  const queryParameters = q.parameters.map((val, idx) => toBigQueryParam(`p${idx}`, val));
  const res = await fetchImpl(
    `https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(target.projectId)}/queries`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: q.sql,
        useLegacySql: false,
        useQueryCache: true,
        maxResults: maxRows,
        timeoutMs,
        defaultDataset: { projectId: target.projectId, datasetId: target.dataset },
        ...(target.location ? { location: target.location } : {}),
        ...(queryParameters.length > 0 ? { parameterMode: 'NAMED', queryParameters } : {}),
      }),
      ...(signal ? { signal } : {}),
    },
  );
  if (res.status === 401 || res.status === 403) {
    throw new DatasourceError('datasource_auth_failed');
  }
  if (!res.ok) {
    throw new DatasourceError('query_failed');
  }
  const json = (await res.json()) as {
    schema?: { fields?: { name?: string }[] };
    rows?: { f?: { v?: unknown }[] }[];
    totalRows?: string;
  };
  const columns = (json.schema?.fields ?? []).map((f, i) => f.name ?? `col_${i}`);
  const allRows = (json.rows ?? []).map((r) => (r.f ?? []).map((c) => c.v ?? null));
  const truncated = allRows.length > maxRows || Number(json.totalRows ?? allRows.length) > maxRows;
  return { columns, rows: allRows.slice(0, maxRows), truncated };
}

export function createBigQueryConnector(target: BigQueryTarget, fetchImpl: typeof fetch = fetch): PooledConnector {
  let cachedToken: { value: string; expiresAt: number } | null = null;
  const getToken = async (signal?: AbortSignal): Promise<string> => {
    if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
    const tok = await fetchGoogleAccessToken(target, fetchImpl, signal);
    cachedToken = { value: tok, expiresAt: Date.now() + 50 * 60_000 };
    return tok;
  };

  return {
    dialect: 'bigquery',
    execute(q: CompiledQuery, opts: ExecuteOptions): Promise<RawResult> {
      const ac = new AbortController();
      const signal = opts.signal ? AbortSignal.any([ac.signal, opts.signal]) : ac.signal;
      return withDeadline(
        (async () => {
          const token = await getToken(signal);
          return runBigQueryRequest(target, token, q, opts.maxRows, opts.timeoutMs, fetchImpl, signal);
        })(),
        opts.timeoutMs,
        () => ac.abort(),
        opts.signal,
      );
    },
    async close(): Promise<void> {
      cachedToken = null;
    },
  };
}

export async function openBigQuerySession(
  target: BigQueryTarget,
  fetchImpl: typeof fetch = fetch,
): Promise<TestSession> {
  const token = await fetchGoogleAccessToken(target, fetchImpl);
  return {
    dialect: 'bigquery',
    async serverVersion(): Promise<string | null> {
      return `BigQuery (${target.location ?? 'US'})`;
    },
    async query(sqlText: string): Promise<Row[]> {
      const r = await runBigQueryRequest(
        target,
        token,
        { sql: sqlText, parameters: [] },
        100,
        5000,
        fetchImpl,
      );
      return r.rows.map((vals) => Object.fromEntries(r.columns.map((c, idx) => [c, vals[idx] ?? null])));
    },
    async ddlProbe(tableName: string): Promise<DdlProbeOutcome> {
      assertProbeName(tableName);
      // no-string-sql: allow -- Name validated by assertProbeName (/^noesis_ro_probe_[0-9a-f]{8}$/).
      const probeSql = `CREATE TABLE \`${tableName}\` (x INT64)`;
      const res = await fetchImpl(
        `https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(target.projectId)}/queries`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: probeSql,
            useLegacySql: false,
            defaultDataset: { projectId: target.projectId, datasetId: target.dataset },
            timeoutMs: 5000,
          }),
        },
      );
      if (res.status === 403 || res.status === 401) {
        return { kind: 'denied', code: '42501' };
      }
      if (res.ok) return { kind: 'allowed' };
      return { kind: 'error', code: `http_${res.status}` };
    },
    async close(): Promise<void> {},
  };
}
