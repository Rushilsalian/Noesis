import { appendFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Pool, type PoolClient } from 'pg';
import { expect } from 'vitest';
import { loadTestEnv } from './env';
import { USER_ID_FILE } from './user-ids';

export const env = loadTestEnv();
const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false } } as const;

export const svc: SupabaseClient = createClient(env.url, env.secretKey, NO_SESSION);
export const anon: SupabaseClient = createClient(env.url, env.publishableKey, NO_SESSION);

export type TestUser = { id: string; email: string };
export type Err = { code?: string; message: string } | null;
export type Res = { data: unknown; error: Err };

export async function mkRlsUser(
  runId: string,
  tag: string,
  opts?: { isPlatformAdmin?: boolean },
): Promise<TestUser> {
  const email = `noesis-rls+${runId}-${tag}@example.com`;
  const { data, error } = await svc
    .from('noesis_users')
    .insert({
      email,
      is_platform_admin: opts?.isPlatformAdmin ?? false,
      email_verified_at: new Date().toISOString(),
    })
    .select('id, email')
    .single();
  if (error || !data) throw new Error(`mkRlsUser ${tag} failed: ${error?.message}`);
  const id = data.id as string;
  appendFileSync(USER_ID_FILE, `${id}\n`);
  return { id, email: data.email as string };
}

export async function deleteRlsUsers(userIds: readonly string[], emails: readonly string[] = []): Promise<void> {
  for (const email of emails) {
    await svc.from('noesis_auth_codes').delete().eq('email', email.toLowerCase());
  }
  for (const id of userIds) {
    await svc.from('noesis_users').delete().eq('id', id);
  }
}

export function getAppDbUrl(): string | null {
  return process.env.NOESIS_TEST_DATABASE_URL?.trim() || process.env.NOESIS_DATABASE_URL?.trim() || null;
}

export function hasAppDb(): boolean {
  return Boolean(getAppDbUrl());
}

function resolveCaPem(): string | undefined {
  const raw = process.env.NOESIS_DATABASE_CA_PEM?.trim() || process.env.NOESIS_DEMO_DATABASE_CA_PEM?.trim();
  if (!raw) return undefined;
  const normalised = raw.replace(/\\n/g, '\n');
  if (normalised.includes('BEGIN CERTIFICATE')) return normalised;
  const decoded = Buffer.from(raw, 'base64').toString('utf8');
  return decoded.includes('BEGIN CERTIFICATE') ? decoded : normalised;
}

let pool: Pool | null = null;
function getPool(): Pool {
  const conn = getAppDbUrl();
  if (!conn) throw new Error('Missing NOESIS_TEST_DATABASE_URL or NOESIS_DATABASE_URL for noesis_app RLS queries.');
  if (!pool) {
    const parsed = new URL(conn);
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const ca = resolveCaPem();
    pool = new Pool({
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 5432,
      database: decodeURIComponent(parsed.pathname.replace(/^\//, '')) || 'postgres',
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      max: 4,
      ...(isLocal ? {} : { ssl: { rejectUnauthorized: true, servername: parsed.hostname, ...(ca ? { ca } : {}) } }),
    });
  }
  return pool;
}

export async function withAppUser<T>(userId: string | null, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await client.query('set local role noesis_app');
    await client.query("select set_config('noesis.user_id', $1, true)", [userId ?? '']);
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (err) {
    try {
      await client.query('rollback');
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function expectDeniedQuery(
  client: PoolClient,
  sql: string,
  params: unknown[] = [],
  expectedCode = '42501',
): Promise<void> {
  await client.query('savepoint rls_chk');
  let caught: unknown = null;
  try {
    await client.query(sql, params);
  } catch (err) {
    caught = err;
    await client.query('rollback to savepoint rls_chk');
  }
  await client.query('release savepoint rls_chk');
  if (!caught) {
    throw new Error(`Expected query to fail with ${expectedCode}, but it succeeded: ${sql}`);
  }
  expect(caught).toMatchObject({ code: expectedCode });
}

export async function closeAppPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

