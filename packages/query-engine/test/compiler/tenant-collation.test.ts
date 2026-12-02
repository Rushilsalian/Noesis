import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import mysql from 'mysql2/promise';
import sql from 'mssql';
import { describe, expect, it } from 'vitest';
import type { Dataset } from '@noesis/shared';
import { compileQuery } from '../../src/compiler';
import { dataset, spec } from '../../src/compiler/fixtures';
import { coerceTenantValue, tenantColumnTypeMatches } from '../../src';
import type { Dialect } from '../../src/types';

/**
 * Embed tenant isolation: the tenant predicate must match EXACT BYTES, whatever the column
 * collation (spec docs/specs/embed-sdk.md sections 9 and 10, Q7).
 *
 * Unit tests (always run): compiled shapes and the declared-vs-actual column type gate.
 * Live MSSQL (opt-in, NOESIS_LIVE_MSSQL_TEST=1): the real compiled SQL runs against the local
 * SQL Server using #temp tables only (no persistent writes), with the read-only login from
 * tools/lineage-cli/.env.local.
 * Live MySQL (opt-in, NOESIS_LIVE_MYSQL_TEST=1 plus NOESIS_MYSQL_HOST/PORT/USER/PASSWORD/DATABASE):
 * same with CREATE TEMPORARY TABLE. Nothing is ever printed.
 */

const TENANTS = ['acme', 'ACME', 'acme ', 'acmé'] as const;
const probeDataset = (over: Partial<Dataset> = {}): Dataset => ({
  ...dataset,
  source: { schema: 'dbo', table: 'noesis_tenant_probe' },
  ...over,
});

describe('tenant predicate shape per dialect (unit)', () => {
  const tenantSql = (dialect: Dialect, type: Dataset['tenantColumnType'], value: string | number) =>
    compileQuery({
      spec: spec({ measures: ['orders'] }),
      dataset: { ...dataset, tenantColumnType: type },
      dialect,
      scope: { kind: 'tenant', value },
    });

  it('postgres string: indexable equality AND an exact byte comparison under collate "C", both bound', () => {
    const c = tenantSql('postgres', 'string', 'acme');
    expect(c.sql).toContain('"tenant_id" = $1 and "tenant_id"::text collate "C" = $2');
    expect(c.parameters.slice(0, 2)).toEqual(['acme', 'acme']);
  });
  it('mysql string: equality AND cast(... as binary) comparison', () => {
    const c = tenantSql('mysql', 'string', 'acme');
    expect(c.sql).toMatch(/`tenant_id` = \? and cast\(`tenant_id` as binary\) = cast\(\? as binary\)/);
  });
  it('mssql string: equality AND a varbinary comparison of the nvarchar form', () => {
    const c = tenantSql('mssql', 'string', 'acme');
    expect(c.sql).toContain('cast(cast("tenant_id" as nvarchar(4000)) as varbinary(8000)) = cast(@2 as varbinary(8000))');
  });
  it('mysql integer and uuid tenants also get the exact byte term (a varchar column vs an integer coerces numerically)', () => {
    const i = tenantSql('mysql', 'integer', '12');
    expect(i.sql).toMatch(/`tenant_id` = \? and cast\(`tenant_id` as binary\) = cast\(\? as binary\)/);
    expect(i.parameters.slice(0, 2)).toEqual([12, 12]);
    const u = tenantSql('mysql', 'uuid', '11111111-1111-4111-8111-111111111111');
    expect(u.sql).toContain('cast(`tenant_id` as binary)');
  });
  it('postgres and mssql integer tenants stay a plain typed equality', () => {
    for (const d of ['postgres', 'mssql'] as const) {
      const c = tenantSql(d, 'integer', 7);
      expect(c.sql).not.toContain('varbinary');
      expect(c.sql).not.toContain('collate');
      expect(c.parameters[0]).toBe(7);
    }
  });
  it('the tenant value never appears in the SQL text, for any of the four dialect shapes', () => {
    for (const d of ['postgres', 'mysql', 'mssql'] as const) {
      for (const t of TENANTS) expect(tenantSql(d, 'string', t).sql).not.toContain(t.trim() || 'x');
    }
  });
  it('integer tenant: "12abc", "012 ", " 12", "1e1", "12.0" and "0x0C" are rejected, "012" coerces to 12 only for a declared integer', () => {
    for (const bad of ['12abc', '012 ', ' 12', '1e1', '12.0', '0x0C', '', '+12', '--1']) {
      expect(() => coerceTenantValue('integer', bad), bad).toThrow();
    }
    expect(coerceTenantValue('integer', '012')).toBe(12);
    expect(coerceTenantValue('string', '012')).toBe('012');
  });
});

describe('declared tenant column type must match the real column (publish gate, unit)', () => {
  it('mssql char and nchar tenant columns are blocked for a string tenant (blank padded: the exact-bytes term could never match)', () => {
    for (const t of ['char', 'nchar', 'CHAR', ' nchar ', 'text', 'ntext', 'sysname_x']) {
      expect(tenantColumnTypeMatches('mssql', 'string', t), t).toBe(false);
    }
    for (const t of ['varchar', 'nvarchar', 'NVARCHAR']) expect(tenantColumnTypeMatches('mssql', 'string', t), t).toBe(true);
  });
  it('a varchar column declared as integer is blocked on every dialect (the MySQL "12abc" = 12 leak)', () => {
    for (const d of ['postgres', 'mysql', 'mssql'] as const) {
      for (const t of ['varchar', 'character varying', 'text', 'char', 'nvarchar']) {
        expect(tenantColumnTypeMatches(d, 'integer', t), `${d} ${t}`).toBe(false);
      }
    }
    expect(tenantColumnTypeMatches('mysql', 'integer', 'int')).toBe(true);
    expect(tenantColumnTypeMatches('mysql', 'integer', 'bigint')).toBe(true);
  });
  it('an integer column declared as string, and uuid mismatches, are blocked', () => {
    for (const d of ['postgres', 'mysql', 'mssql'] as const) {
      expect(tenantColumnTypeMatches(d, 'string', 'integer'), d).toBe(false);
      expect(tenantColumnTypeMatches(d, 'string', 'int'), d).toBe(false);
      expect(tenantColumnTypeMatches(d, 'uuid', 'varchar'), d).toBe(false);
    }
    expect(tenantColumnTypeMatches('postgres', 'string', 'citext')).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Live helpers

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

function mssqlEnv(): Record<string, string> | null {
  const file = findEnvFile();
  if (!file) return null;
  const env: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) env[m[1] as string] = (m[2] as string).replace(/^["']|["']$/g, '');
  }
  return env;
}

const liveMssql = process.env.NOESIS_LIVE_MSSQL_TEST === '1';

describe.skipIf(!liveMssql)('live MSSQL: tenant exact-bytes under real collations (#temp tables only)', () => {
  const env = mssqlEnv();
  const COLLATIONS = [
    'SQL_Latin1_General_CP1_CI_AS', // CI_AS, the SQL Server default family
    'Latin1_General_100_CI_AI', // accent-insensitive: the first term alone also matches "acmé"
    'Latin1_General_100_CI_AS_SC_UTF8', // UTF-8 varchar column
  ] as const;

  async function withPool<T>(fn: (pool: sql.ConnectionPool) => Promise<T>): Promise<T> {
    if (!env?.NOESIS_MSSQL_SERVER || !env.NOESIS_MSSQL_PASSWORD) throw new Error('tools/lineage-cli/.env.local has no MSSQL settings');
    const [host, port] = env.NOESIS_MSSQL_SERVER.split(',');
    const pool = new sql.ConnectionPool({
      server: host === 'localhost' ? '127.0.0.1' : (host as string),
      port: port ? Number(port) : 1433,
      database: env.NOESIS_MSSQL_DATABASE ?? 'AdventureWorks2022',
      user: env.NOESIS_MSSQL_USER ?? 'noesis_dev',
      password: env.NOESIS_MSSQL_PASSWORD,
      connectionTimeout: 5_000,
      requestTimeout: 30_000,
      pool: { max: 1, min: 0 },
      options: { encrypt: true, trustServerCertificate: true, useUTC: true },
    });
    await pool.connect();
    try {
      return await fn(pool);
    } finally {
      await pool.close();
    }
  }

  /** One batch = one session, so the #temp table is visible to the compiled query. */
  async function probe(
    columnType: 'varchar(50)' | 'nvarchar(50)',
    collation: string,
    run: (query: (tenant: string | number, ds?: Dataset) => Promise<string[]>, firstTermOnly: (t: string) => Promise<number>) => Promise<void>,
  ): Promise<void> {
    await withPool(async (pool) => {
      const setup =
        `create table #noesis_tenant_probe (tenant_id ${columnType} collate ${collation} not null, region varchar(10) not null);` +
        `insert into #noesis_tenant_probe (tenant_id, region) values ('acme','r_lower'),('ACME','r_upper'),('acme ','r_space'),(N'acm' + nchar(233),'r_accent');`;
      const query = async (tenant: string | number, ds: Dataset = probeDataset()): Promise<string[]> => {
        const c = compileQuery({
          spec: spec({ dimensions: [{ field: 'region' }], measures: ['orders'], sort: [{ field: 'region', dir: 'asc' }] }),
          dataset: ds,
          dialect: 'mssql',
          scope: { kind: 'tenant', value: tenant },
        });
        const text = c.sql.replace('"dbo"."noesis_tenant_probe"', '#noesis_tenant_probe');
        expect(text).toContain('#noesis_tenant_probe');
        const req = pool.request();
        c.parameters.forEach((v, i) => req.input(String(i + 1), v));
        const res = await req.query(`${setup}\n${text}`);
        return (res.recordset as { region: string }[]).map((r) => r.region);
      };
      const firstTermOnly = async (t: string): Promise<number> => {
        const req = pool.request();
        req.input('1', t);
        const res = await req.query(`${setup}\nselect count(*) as n from #noesis_tenant_probe where tenant_id = @1`);
        return (res.recordset as { n: number }[])[0]!.n;
      };
      await run(query, firstTermOnly);
    });
  }

  for (const collation of COLLATIONS) {
    for (const columnType of ['varchar(50)', 'nvarchar(50)'] as const) {
      it(`${columnType} ${collation}: each of acme, ACME, "acme ", acmé matches exactly its own row`, async () => {
        await probe(columnType, collation, async (query, firstTermOnly) => {
          // Sanity: the collation really is lax, otherwise this test proves nothing.
          expect(await firstTermOnly('acme'), 'plain equality over-matches (CI + PAD SPACE)').toBeGreaterThanOrEqual(3);
          const expected: Record<string, string> = {
            acme: 'r_lower',
            ACME: 'r_upper',
            'acme ': 'r_space',
            'acmé': 'r_accent',
          };
          for (const t of TENANTS) expect(await query(t), `tenant ${JSON.stringify(t)}`).toEqual([expected[t]]);
        });
      });

      it(`${columnType} ${collation}: near misses match nothing (case variants, extra or missing padding, other accents)`, async () => {
        await probe(columnType, collation, async (query) => {
          for (const t of ['Acme', 'aCME', 'acme  ', ' acme', 'acmÉ', 'acme ', 'acmé', "acme' or '1'='1", 'acme%', 'ac_e', '']) {
            expect(await query(t), `tenant ${JSON.stringify(t)}`).toEqual([]);
          }
        });
      });
    }
  }
});

// ---------------------------------------------------------------------------------------------
// MySQL: there is no local MySQL on the dev machine (no mysqld, nothing on 3306), so this stays
// skipped unless NOESIS_LIVE_MYSQL_TEST=1 and the NOESIS_MYSQL_* variables point at a server the
// operator provides. The SQL below is the same compiled predicate the embed path runs.

const liveMysql = process.env.NOESIS_LIVE_MYSQL_TEST === '1';

describe.skipIf(!liveMysql)('live MySQL: tenant exact-bytes and integer coercion (temporary tables only)', () => {
  async function withConn<T>(fn: (c: mysql.Connection) => Promise<T>): Promise<T> {
    const conn = await mysql.createConnection({
      host: process.env.NOESIS_MYSQL_HOST ?? '127.0.0.1',
      port: Number(process.env.NOESIS_MYSQL_PORT ?? 3306),
      user: process.env.NOESIS_MYSQL_USER as string,
      password: process.env.NOESIS_MYSQL_PASSWORD as string,
      database: process.env.NOESIS_MYSQL_DATABASE as string,
      charset: 'utf8mb4',
    });
    try {
      return await fn(conn);
    } finally {
      await conn.end();
    }
  }
  const run = async (conn: mysql.Connection, ds: Dataset, tenant: string | number): Promise<string[]> => {
    const c = compileQuery({
      spec: spec({ dimensions: [{ field: 'region' }], measures: ['orders'], sort: [{ field: 'region', dir: 'asc' }] }),
      dataset: ds,
      dialect: 'mysql',
      scope: { kind: 'tenant', value: tenant },
    });
    const text = c.sql.replace('`dbo`.`noesis_tenant_probe`', '`noesis_tenant_probe`');
    const [rows] = await conn.execute(text, c.parameters);
    return (rows as { region: string }[]).map((r) => r.region);
  };

  it.each(['utf8mb4_0900_ai_ci', 'utf8mb4_general_ci', 'utf8mb4_unicode_ci'])(
    'varchar %s (PAD SPACE or NO PAD, case and accent insensitive): exactly one match per tenant',
    async (collation) => {
      await withConn(async (conn) => {
        await conn.query(`create temporary table noesis_tenant_probe (tenant_id varchar(50) character set utf8mb4 collate ${collation} not null, region varchar(10) not null)`);
        await conn.query("insert into noesis_tenant_probe values ('acme','r_lower'),('ACME','r_upper'),('acme ','r_space'),(concat('acm', char(233 using utf8mb4)),'r_accent')");
        const expected: Record<string, string> = { acme: 'r_lower', ACME: 'r_upper', 'acme ': 'r_space', 'acmé': 'r_accent' };
        for (const t of TENANTS) expect(await run(conn, probeDataset(), t), JSON.stringify(t)).toEqual([expected[t]]);
      });
    },
  );

  it('a varchar column with an integer-declared tenant 12 matches 0 rows for "12abc", "012", "12 " (no numeric coercion leak)', async () => {
    await withConn(async (conn) => {
      await conn.query('create temporary table noesis_tenant_probe (tenant_id varchar(50) not null, region varchar(10) not null)');
      await conn.query("insert into noesis_tenant_probe values ('12abc','r_abc'),('012','r_zero'),('12 ','r_pad'),(' 12','r_lead'),('12.0','r_dec')");
      const ds = probeDataset({ tenantColumnType: 'integer' });
      expect(await run(conn, ds, 12)).toEqual([]);
      expect(await run(conn, ds, '12')).toEqual([]);
      // and the exact row is found when it exists
      await conn.query("insert into noesis_tenant_probe values ('12','r_exact')");
      expect(await run(conn, ds, 12)).toEqual(['r_exact']);
    });
  });
});
