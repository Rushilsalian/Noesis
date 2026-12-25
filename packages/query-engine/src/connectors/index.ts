import { isIP } from 'node:net';
import type { Connector, GetConnector, LoadedDatasource } from '../types';
import { NetError, privateHostsAllowed, resolvePinnedHost } from '../net/guard';
import type { EnvLike, LookupAll } from '../net/guard';
import { SecretError, decryptSecret, loadKeyring } from '../secrets/crypto';
import type { Keyring } from '../secrets/crypto';
import { DatasourceError } from './errors';
import { createBigQueryConnector, openBigQuerySession, parseBigQueryCredentials, type BigQueryTarget } from './bigquery';
import { createClickHouseConnector, openClickHouseSession, type ClickHouseTarget } from './clickhouse';
import { createMssqlConnector, openMssqlSession } from './mssql';
import type { MssqlTarget } from './mssql';
import { buildMysqlPool, createMysqlConnector, openMysqlSession } from './mysql';
import type { MysqlTarget } from './mysql';
import { PoolCache } from './pool-cache';
import { buildPgPool, createPgConnector, demoTargetFromUrl, openPgSession } from './postgres';
import type { PgTarget } from './postgres';
import { createSnowflakeConnector, openSnowflakeSession, type SnowflakeTarget } from './snowflake';
import { createPinnedFetch } from './pinned-fetch';
import type { PooledConnector, TestSession } from './session';

export { DatasourceError, mapDriverError, withDeadline } from './errors';
export type { DatasourceErrorCode } from './errors';
export { PoolCache } from './pool-cache';
export type { DdlProbeOutcome, PooledConnector, Row, TestSession } from './session';
export { createPgConnector, demoTargetFromUrl } from './postgres';
export type { PgClientLike, PgPoolLike } from './postgres';

export interface ConnectorDeps {
  env?: EnvLike;
  lookup?: LookupAll;
  keyring?: () => Keyring;
}

/** Connections per instance for the demo datasource (role connection limit is 3). */
export const DEMO_POOL_MAX = 1;

const pools = new PoolCache<PooledConnector>(20, 5 * 60_000);

const building = new Map<string, Promise<PooledConnector>>();

/** Pool key: datasourceId:configVersion (demo shares one pool). */
export function poolKey(ds: LoadedDatasource): string {
  return ds.type === 'demo' ? 'demo' : `${ds.id}:${ds.configVersion}`;
}

/** Live pool keys (diagnostics and tests; never contains secrets). */
export function poolKeys(): string[] {
  return pools.keys();
}

type Target =
  | { kind: 'postgres'; target: PgTarget; poolMax?: number }
  | { kind: 'mysql'; target: MysqlTarget }
  | { kind: 'mssql'; target: MssqlTarget }
  | { kind: 'bigquery'; target: BigQueryTarget }
  | { kind: 'snowflake'; target: SnowflakeTarget; fetchImpl: typeof fetch }
  | { kind: 'clickhouse'; target: ClickHouseTarget };

/** Decrypts the secret and resolves the host to a pinned IP. Plaintext stays in this scope. */
async function buildTarget(ds: LoadedDatasource, deps: ConnectorDeps): Promise<Target> {
  const env = deps.env ?? process.env;
  const cfg = ds.config;

  if (cfg.type === 'demo') {
    const url = env.NOESIS_DEMO_DATABASE_URL;
    if (!url) throw new DatasourceError('internal');
    // The shared demo role has `connection limit 3` behind Supavisor, and several serverless
    // instances may be warm at once: one connection per instance, extra queries queue.
    return { kind: 'postgres', target: demoTargetFromUrl(url, env.NOESIS_DEMO_DATABASE_CA_PEM), poolMax: DEMO_POOL_MAX };
  }

  if (ds.secretCiphertext === null) throw new DatasourceError('internal');
  let password: string;
  try {
    const keyring = deps.keyring ? deps.keyring() : loadKeyring(env);
    password = decryptSecret(ds.secretCiphertext, { datasourceId: ds.id, workspaceId: ds.workspaceId }, keyring);
  } catch (e) {
    if (e instanceof SecretError) throw new DatasourceError('internal');
    throw e;
  }

  if (cfg.type === 'bigquery') {
    const creds = parseBigQueryCredentials(password);
    return {
      kind: 'bigquery',
      target: {
        projectId: cfg.projectId,
        dataset: cfg.dataset,
        location: cfg.location,
        clientEmail: creds.clientEmail,
        privateKey: creds.privateKey,
      },
    };
  }

  let pinned;
  try {
    pinned = await resolvePinnedHost(cfg.host, {
      env,
      user: cfg.user,
      ...(deps.lookup ? { lookup: deps.lookup } : {}),
    });
  } catch (e) {
    if (e instanceof NetError) {
      throw new DatasourceError(e.code === 'blocked_host' ? 'blocked_host' : 'datasource_unreachable');
    }
    throw e;
  }
  const allowPrivate = privateHostsAllowed(env);
  const servername = isIP(cfg.host) ? undefined : cfg.host;

  if (cfg.type === 'snowflake') {
    return {
      kind: 'snowflake',
      // Connects only to the address that passed the SSRF check; never follows redirects.
      fetchImpl: createPinnedFetch(cfg.host, pinned),
      target: {
        host: cfg.host,
        database: cfg.database,
        schema: cfg.schema,
        warehouse: cfg.warehouse,
        user: cfg.user,
        role: cfg.role,
        token: password,
      },
    };
  }
  if (cfg.type === 'clickhouse') {
    return {
      kind: 'clickhouse',
      target: {
        host: cfg.host,
        port: cfg.port,
        database: cfg.database,
        user: cfg.user,
        password,
        tls: !(allowPrivate && cfg.ssl.mode === 'require' && cfg.port === 8123),
      },
    };
  }

  if (cfg.type === 'postgres') {
    return {
      kind: 'postgres',
      target: {
        host: pinned.address,
        port: cfg.port,
        database: cfg.database,
        user: cfg.user,
        password,
        ssl: {
          ...(servername ? { servername } : {}),
          // Both modes verify the certificate on Vercel; `require` is relaxed only for local dev.
          rejectUnauthorized: !(allowPrivate && cfg.ssl.mode === 'require'),
          ...(cfg.ssl.caPem ? { ca: cfg.ssl.caPem } : {}),
        },
      },
    };
  }
  if (cfg.type === 'mysql') {
    return {
      kind: 'mysql',
      target: {
        host: pinned.address,
        port: cfg.port,
        database: cfg.database,
        user: cfg.user,
        password,
        ssl: {
          ...(servername ? { servername } : {}),
          rejectUnauthorized: !(allowPrivate && cfg.ssl.mode === 'require'),
          ...(cfg.ssl.caPem ? { ca: cfg.ssl.caPem } : {}),
        },
      },
    };
  }
  return {
    kind: 'mssql',
    target: {
      host: pinned.address,
      serverName: cfg.host,
      port: cfg.port,
      database: cfg.database,
      user: cfg.user,
      password,
      trustServerCertificate: cfg.trustServerCertificate && allowPrivate,
      // Every tedious connection hop (including routing redirects) re-runs the SSRF guard.
      revalidate: async () => {
        try {
          return (
            await resolvePinnedHost(cfg.host, {
              env,
              user: cfg.user,
              ...(deps.lookup ? { lookup: deps.lookup } : {}),
            })
          ).address;
        } catch (e) {
          if (e instanceof NetError) {
            throw new DatasourceError(e.code === 'blocked_host' ? 'blocked_host' : 'datasource_unreachable');
          }
          throw e;
        }
      },
    },
  };
}

function makeConnector(t: Target): PooledConnector {
  switch (t.kind) {
    case 'postgres':
      return createPgConnector(buildPgPool(t.target, t.poolMax ? { max: t.poolMax } : {}));
    case 'mysql':
      return createMysqlConnector(buildMysqlPool(t.target));
    case 'mssql':
      return createMssqlConnector(t.target);
    case 'bigquery':
      return createBigQueryConnector(t.target);
    case 'snowflake':
      return createSnowflakeConnector(t.target, t.fetchImpl);
    case 'clickhouse':
      return createClickHouseConnector(t.target);
  }
}

/** Pooled connector for query execution (LRU keyed by datasourceId:configVersion). */
export function createGetConnector(deps: ConnectorDeps = {}): GetConnector {
  return async (ds: LoadedDatasource): Promise<Connector> => {
    const key = poolKey(ds);
    const hit = pools.get(key);
    if (hit) return hit;
    // Concurrent cold callers (a dashboard fires one request per chart) share one build.
    // Without this each built its own pool and PoolCache.set closed the previous one mid-use.
    const pending = building.get(key);
    if (pending) return pending;
    const p = (async () => {
      const target = await buildTarget(ds, deps);
      const inner = makeConnector(target);
      // Lease wrapper: eviction can never close the pool under a running query.
      const connector: PooledConnector = {
        dialect: inner.dialect,
        execute: (q, o) => pools.run(connector, () => inner.execute(q, o)),
        close: () => inner.close(),
      };
      // A config change makes every older `id:version` pool unreachable: drop them now.
      if (ds.type !== 'demo') {
        for (const k of pools.keys()) {
          if (k !== key && k.startsWith(`${ds.id}:`)) pools.delete(k);
        }
      }
      pools.set(key, connector);
      return connector;
    })();
    building.set(key, p);
    try {
      return await p;
    } finally {
      building.delete(key);
    }
  };
}

export const getConnector: GetConnector = createGetConnector();

/** One-off, non-pooled connection for the connection test. Caller must `close()`. */
export async function openTestSession(ds: LoadedDatasource, deps: ConnectorDeps = {}): Promise<TestSession> {
  const t = await buildTarget(ds, deps);
  switch (t.kind) {
    case 'postgres':
      return openPgSession(buildPgPool(t.target, { max: 1 }));
    case 'mysql':
      return openMysqlSession(buildMysqlPool(t.target));
    case 'mssql':
      return openMssqlSession(t.target);
    case 'bigquery':
      return openBigQuerySession(t.target);
    case 'snowflake':
      return openSnowflakeSession(t.target, t.fetchImpl);
    case 'clickhouse':
      return openClickHouseSession(t.target);
  }
}
