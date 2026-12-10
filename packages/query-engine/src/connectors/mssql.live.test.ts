import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkReadOnly } from '../readonly/check';
import { createMssqlConnector, openMssqlSession } from './mssql';
import type { MssqlTarget } from './mssql';

/**
 * Opt-in live check against the local SQL Server (read-only login from
 * tools/lineage-cli/.env.local). Run with NOESIS_LIVE_MSSQL_TEST=1. Prints no values.
 */
const enabled = process.env.NOESIS_LIVE_MSSQL_TEST === '1';

function findEnvFile(): string | null {
  let dir = resolve(process.cwd());
  for (let i = 0; i < 8; i++) {
    const candidate = join(dir, 'tools', 'lineage-cli', '.env.local');
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function target(): MssqlTarget | null {
  const file = findEnvFile();
  if (!file) return null;
  const env: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) env[m[1] as string] = (m[2] as string).replace(/^["']|["']$/g, '');
  }
  const server = env.NOESIS_MSSQL_SERVER;
  const password = env.NOESIS_MSSQL_PASSWORD;
  if (!server || !password || server.includes('\\')) return null; // named instances unsupported
  const [host, port] = server.split(',');
  return {
    host: host === 'localhost' ? '127.0.0.1' : (host as string),
    serverName: host as string,
    port: port ? Number(port) : 1433,
    database: 'AdventureWorks2022',
    user: env.NOESIS_MSSQL_USER ?? 'noesis_dev',
    password,
    trustServerCertificate: true,
  };
}

describe.skipIf(!enabled)('live MSSQL (local, read-only login)', () => {
  const t = target();

  it('connects, passes the read-only verification, and executes a bound-parameter query', async () => {
    expect(t).not.toBeNull();
    if (!t) return;
    const session = await openMssqlSession(t);
    try {
      expect(await session.serverVersion()).toBeTruthy();
      expect(await checkReadOnly(session)).toEqual([]);
    } finally {
      await session.close();
    }
    const connector = createMssqlConnector(t);
    try {
      const res = await connector.execute(
        { sql: 'select top (3) name, object_id from sys.objects where type = @1 order by object_id', parameters: ['U'] },
        { timeoutMs: 5000, maxRows: 2 },
      );
      expect(res.columns).toEqual(['name', 'object_id']);
      expect(res.rows).toHaveLength(2);
      expect(res.truncated).toBe(true);
    } finally {
      await connector.close();
    }
  });

  it('runs inside a rolled-back transaction and does not leak connections when queries are aborted', async () => {
    expect(t).not.toBeNull();
    if (!t) return;
    const connector = createMssqlConnector(t);
    try {
      const inside = await connector.execute({ sql: 'select @@TRANCOUNT as tc', parameters: [] }, { timeoutMs: 5000, maxRows: 1 });
      expect(inside.rows[0]?.[0]).toBe(1);
      // The pool holds 2 connections; 3 aborted queries would exhaust a leaking pool.
      for (let i = 0; i < 3; i++) {
        const ac = new AbortController();
        setTimeout(() => ac.abort(), 200);
        await expect(
          connector.execute({ sql: "WAITFOR DELAY '00:00:05'; select 1 as x", parameters: [] }, { timeoutMs: 5000, maxRows: 1, signal: ac.signal }),
        ).rejects.toBeTruthy();
      }
      const started = Date.now();
      // Both pooled connections: each sees only the wrapper's own transaction (1), so none was left open.
      const after = await Promise.all(
        [0, 1].map(() => connector.execute({ sql: 'select @@TRANCOUNT as tc', parameters: [] }, { timeoutMs: 5000, maxRows: 1 })),
      );
      expect(after.map((r) => r.rows[0]?.[0])).toEqual([1, 1]);
      expect(Date.now() - started).toBeLessThan(3000);
    } finally {
      const closed = await Promise.race([
        connector.close().then(() => 'closed'),
        new Promise((r) => setTimeout(() => r('hung'), 5000)),
      ]);
      expect(closed).toBe('closed');
    }
  }, 30_000);
});
