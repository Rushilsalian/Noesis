import 'server-only';
import { Pool, type PoolClient, type PoolConfig } from 'pg';
import { Uuid } from '@noesis/shared';

let cachedPool: Pool | null = null;
let cachedKey = '';

function resolveDatabaseUrl(env: Record<string, string | undefined> = process.env): string {
  const raw = env.NOESIS_DATABASE_URL?.trim() || env.DATABASE_URL?.trim() || '';
  if (!raw) {
    throw new Error('Missing required environment variable: NOESIS_DATABASE_URL');
  }
  return raw;
}

export function isRlsPoolConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.NOESIS_DATABASE_URL?.trim() || env.DATABASE_URL?.trim());
}

function resolveCaPem(env: Record<string, string | undefined>): string | undefined {
  const raw = env.NOESIS_DATABASE_CA_PEM?.trim() || env.NOESIS_DEMO_DATABASE_CA_PEM?.trim();
  if (!raw) return undefined;
  const normalised = raw.replace(/\\n/g, '\n');
  if (normalised.includes('BEGIN CERTIFICATE')) return normalised;
  const decoded = Buffer.from(raw, 'base64').toString('utf8');
  return decoded.includes('BEGIN CERTIFICATE') ? decoded : normalised;
}

function buildPoolConfig(url: string, env: Record<string, string | undefined>): PoolConfig {
  const parsed = new URL(url);
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  const ca = resolveCaPem(env);
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 5432,
    database: decodeURIComponent(parsed.pathname.replace(/^\//, '')) || 'postgres',
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    max: 5,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 10_000,
    ...(isLocal ? {} : { ssl: { rejectUnauthorized: true, servername: parsed.hostname, ...(ca ? { ca } : {}) } }),
  };
}

export function getRlsPool(env: Record<string, string | undefined> = process.env): Pool {
  const url = resolveDatabaseUrl(env);
  if (cachedPool && cachedKey === url) {
    return cachedPool;
  }
  cachedPool = new Pool(buildPoolConfig(url, env));
  cachedKey = url;
  return cachedPool;
}

/**
 * Runs server queries inside a Postgres transaction scoped to `noesis_app` and `noesis.user_id`.
 * RLS policies on `noesis_*` tables enforce membership/ownership even if app logic has a bug.
 */
export async function withUserRls<T>(
  userId: string,
  fn: (client: PoolClient) => Promise<T>,
  poolOverride?: Pool,
): Promise<T> {
  const parsedId = Uuid.safeParse(userId);
  if (!parsedId.success) {
    throw new Error('Invalid userId for RLS transaction');
  }
  const pool = poolOverride ?? getRlsPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE noesis_app');
    await client.query("SELECT pg_catalog.set_config('noesis.user_id', $1, true)", [parsedId.data]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error after primary failure
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function closeRlsPool(): Promise<void> {
  if (cachedPool) {
    const p = cachedPool;
    cachedPool = null;
    cachedKey = '';
    await p.end();
  }
}

