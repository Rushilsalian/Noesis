import { describe, expect, it } from 'vitest';
import { CatalogSnapshot } from '@noesis/shared';
import { DatasourceError } from '../connectors/errors';
import type { Connector, CompiledQuery, ExecuteOptions, RawResult } from '../types';
import {
  CatalogReadError,
  createCatalogRunner,
  readCatalog,
  readMssqlCatalog,
  readMysqlCatalog,
  readPostgresCatalog,
  readSnowflakeCatalog,
  type CatalogRunner,
  type Row,
} from './index';
import { formatMssqlType } from './mssql';
import { mysqlRoutineDefinition } from './mysql';
import { formatSnowflakeType } from './snowflake';

type Rule = [match: RegExp, rows: Row[]];

/** A runner that replays recorded rows by matching the statement text, and records every call. */
function replay(rules: Rule[]): CatalogRunner & { calls: { sql: string; params: readonly unknown[] }[] } {
  const calls: { sql: string; params: readonly unknown[] }[] = [];
  return {
    calls,
    async run(sql, params = []) {
      calls.push({ sql, params });
      const hit = rules.find(([re]) => re.test(sql));
      return hit ? hit[1] : [];
    },
  };
}

describe('postgres catalog reader', () => {
  const rules: Rule[] = [
    [/SELECT version\(\)/, [['PostgreSQL 17.2']]],
    [/current_database/, [['shop']]],
    [/FROM \(\s*SELECT n\.nspname AS schema_name, c\.relname AS obj_name,\s*CASE c\.relkind/, [
      ['public', 'orders', 'U'],
      ['public', 'v_orders', 'V'],
      ['public', 'refresh_orders', 'P'],
    ]],
    [/a\.attnum > 0/, [
      ['public', 'orders', 'id', 'integer', false],
      ['public', 'orders', 'note', 'text', true],
    ]],
    [/contype = 'f'/, [
      ['fk_o', 'public', 'orders', 'public', 'cust', 'cust_id'],
      ['fk_o', 'public', 'orders', 'public', 'cust', 'cust_id2'],
    ]],
    [/pg_get_viewdef/, [['public', 'v_orders', 'CREATE VIEW public.v_orders AS SELECT 1'], ['public', 'refresh_orders', null]]],
    [/pg_depend/, [['public', 'v_orders', 'public', 'orders']]],
    [/reltuples/, [['public', 'orders', '120']]],
  ];

  it('maps recorded rows to a valid v2 snapshot', async () => {
    const s = await readPostgresCatalog(replay(rules), { schemas: [], maxObjects: 100 });
    expect(CatalogSnapshot.safeParse(s).success).toBe(true);
    expect(s.formatVersion).toBe(2);
    expect(s.dialect).toBe('postgres');
    expect(s.databaseName).toBe('shop');
    expect(s.objects).toHaveLength(3);
    expect(s.columns[1]).toMatchObject({ name: 'note', nullable: true });
    expect(s.foreignKeys).toEqual([
      { name: 'fk_o', parentSchema: 'public', parentTable: 'orders', refSchema: 'public', refTable: 'cust', columns: ['cust_id', 'cust_id2'] },
    ]);
    expect(s.modules[1]?.definition).toBeNull();
    expect(s.dependencies[0]).toMatchObject({ referencingName: 'v_orders', referencedName: 'orders' });
    expect(s.rowCounts[0]?.rows).toBe(120);
  });

  it('binds lower-cased schema filters and never interpolates them', async () => {
    const r = replay(rules);
    await readPostgresCatalog(r, { schemas: ["Sales'; drop table x;--"], maxObjects: 100 });
    const filtered = r.calls.filter((c) => c.params.length > 0);
    expect(filtered.length).toBeGreaterThan(0);
    for (const c of filtered) {
      expect(c.params).toEqual([["sales'; drop table x;--"]]);
      expect(c.sql).not.toContain('drop table');
      expect(c.sql).toContain('ANY($1::text[])');
    }
  });

  it('reads triggers into a v3 snapshot', async () => {
    const triggerRows: Row[] = [
      ['public', 'orders', 'audit', 21, 'O', 'public', 'log_change', 'plpgsql', null, 'fresh'],
      ['public', 'orders', 'tsv', '7', 'D', 'pg_catalog', 'tsvector_update_trigger', 'internal', null, null],
    ];
    const r = replay([[/pg_trigger/, triggerRows], ...rules]);
    const s = await readPostgresCatalog(r, { schemas: ['public'], maxObjects: 100 });
    expect(CatalogSnapshot.safeParse(s).success).toBe(true);
    expect(s.formatVersion).toBe(3);
    expect('triggers' in s ? s.triggers : []).toEqual([
      {
        schema: 'public', name: 'orders.audit', parentSchema: 'public', parentName: 'orders', timing: 'after',
        events: ['insert', 'update'], enabled: true, definition: null, functionSchema: 'public', functionName: 'log_change', newTable: 'fresh',
      },
      {
        schema: 'public', name: 'orders.tsv', parentSchema: 'public', parentName: 'orders', timing: 'before',
        events: ['insert'], enabled: false, definition: null, functionSchema: 'pg_catalog', functionName: 'tsvector_update_trigger', language: 'internal',
      },
    ]);
    expect(r.calls.find((c) => c.sql.includes('pg_trigger'))?.params).toEqual([['public']]);
  });

  it('rejects over the plan object cap', async () => {
    await expect(readPostgresCatalog(replay(rules), { schemas: [], maxObjects: 2 })).rejects.toMatchObject({
      code: 'catalog_too_large',
    });
  });
});

describe('mssql catalog reader', () => {
  const rules: Rule[] = [
    [/@@VERSION/, [['Microsoft SQL Server 2022']]],
    [/DB_NAME/, [['AdventureWorks']]],
    [/FROM sys\.objects AS o JOIN sys\.schemas AS s ON s\.schema_id = o\.schema_id WHERE/, [
      ['dbo', 'Orders', 'U '],
      ['dbo', 'vOrders', 'V '],
    ]],
    [/FROM sys\.columns/, [
      ['dbo', 'Orders', 'Id', 'int', 4, 10, 0, 0],
      ['dbo', 'Orders', 'Name', 'nvarchar', 100, 0, 0, 1],
      ['dbo', 'Orders', 'Total', 'decimal', 9, 18, 2, true],
    ]],
    [/sys\.synonyms/, [['dbo', 'syn', '[other].[dbo].[t]']]],
    [/sys\.foreign_keys/, [['fk', 'dbo', 'Orders', 'dbo', 'Cust', 'CustId']]],
    [/sys\.sql_modules/, [['dbo', 'vOrders', 'CREATE VIEW dbo.vOrders AS SELECT 1']]],
    [/sql_expression_dependencies/, [['dbo', 'vOrders', null, null, 'dbo', 'Orders']]],
    [/dm_db_partition_stats/, [['dbo', 'Orders', '5000']]],
  ];

  it('maps rows, trims type codes and formats types', async () => {
    const s = await readMssqlCatalog(replay(rules), { schemas: [], maxObjects: 100 });
    expect(s.dialect).toBe('tsql');
    expect(s.objects.map((o) => o.type)).toEqual(['U', 'V']);
    expect(s.columns.map((c) => c.dataType)).toEqual(['int', 'nvarchar(50)', 'decimal(18,2)']);
    expect(s.columns[0]?.nullable).toBe(false);
    expect(s.synonyms).toHaveLength(1);
    expect(s.dependencies[0]).toMatchObject({ referencedSchema: 'dbo', referencedName: 'Orders', referencedServer: null });
    expect(s.rowCounts[0]?.rows).toBe(5000);
  });

  it('binds schema filters as @n parameters', async () => {
    const r = replay(rules);
    await readMssqlCatalog(r, { schemas: ['dbo', 'sales'], maxObjects: 100 });
    const modules = r.calls.find((c) => c.sql.includes('sys.sql_modules'));
    expect(modules?.params).toEqual(['dbo', 'sales']);
    expect(modules?.sql).toContain('IN (@1, @2)');
    expect(modules?.sql).toContain('SET LOCK_TIMEOUT 5000;');
  });

  it('reads triggers into a v3 snapshot', async () => {
    const triggerRows: Row[] = [
      ['dbo', 'Orders', 'trg', 'TR', 0, 0, 1, 1, 0, 'CREATE TRIGGER dbo.trg ...'],
      ['dbo', 'vOrders', 'clr', 'TA', true, true, 0, 0, '1', null],
    ];
    const r = replay([[/sys\.triggers/, triggerRows], ...rules]);
    const s = await readMssqlCatalog(r, { schemas: ['dbo'], maxObjects: 100 });
    expect(CatalogSnapshot.safeParse(s).success).toBe(true);
    expect(s.formatVersion).toBe(3);
    expect('triggers' in s ? s.triggers : []).toEqual([
      {
        schema: 'dbo', name: 'trg', parentSchema: 'dbo', parentName: 'Orders', timing: 'after',
        events: ['insert', 'update'], enabled: true, definition: 'CREATE TRIGGER dbo.trg ...',
      },
      {
        schema: 'dbo', name: 'clr', parentSchema: 'dbo', parentName: 'vOrders', timing: 'instead_of',
        events: ['delete'], enabled: false, definition: null, language: 'clr',
      },
    ]);
    const call = r.calls.find((c) => c.sql.includes('sys.triggers'));
    expect(call?.params).toEqual(['dbo']);
    expect(call?.sql).toContain('IN (@1)');
  });

  it('still returns the catalog when only the trigger query fails', async () => {
    const base = replay(rules);
    const failing = (code: 'internal' | 'catalog_timeout'): CatalogRunner => ({
      run: async (sql, params) => {
        if (sql.includes('sys.triggers')) throw new CatalogReadError(code);
        return base.run(sql, params);
      },
    });
    const opts = { schemas: [], maxObjects: 100 };
    const s = await readMssqlCatalog(failing('internal'), opts);
    expect(s.formatVersion).toBe(2);
    expect(s).toEqual(await readMssqlCatalog(replay([[/sys\.triggers/, []], ...rules]), opts));
    await expect(readMssqlCatalog(failing('catalog_timeout'), opts)).rejects.toMatchObject({ code: 'catalog_timeout' });
  });

  it('formats types like the Python reader', () => {
    expect(formatMssqlType('varchar', -1, 0, 0)).toBe('varchar(max)');
    expect(formatMssqlType('datetime2', 8, 27, 7)).toBe('datetime2(7)');
  });
});

describe('mysql catalog reader', () => {
  const rules: Rule[] = [
    [/SELECT VERSION\(\)/, [['8.0.36']]],
    [/SELECT DATABASE\(\)/, [['shop']]],
    [/UNION ALL/, [['shop', 'orders', 'U'], ['shop', 'v', 'V'], ['shop', 'calc', 'FN'], ['shop', 'ext', 'P']]],
    [/information_schema\.COLUMNS/, [['shop', 'orders', 'id', 'int', 'NO'], ['shop', 'orders', 'n', 'varchar(10)', 'YES']]],
    [/KEY_COLUMN_USAGE/, [['fk', 'shop', 'orders', 'shop', 'cust', 'cid']]],
    [/information_schema\.VIEWS/, [['shop', 'v', 'select 1']]],
    [/information_schema\.PARAMETERS/, [['shop', 'calc', 'in', 'x', 'int']]],
    [/information_schema\.ROUTINES WHERE/, [
      ['shop', 'calc', 'FUNCTION', 'int', 'BEGIN RETURN x; END'],
      ['shop', 'ext', 'PROCEDURE', null, null],
    ]],
    [/TABLE_ROWS/, [['shop', 'orders', 7]]],
  ];

  it('rebuilds CREATE text and marks unavailable bodies as null', async () => {
    const s = await readMysqlCatalog(replay(rules), { schemas: [], maxObjects: 100 });
    expect(s.dialect).toBe('mysql');
    expect(s.modules.find((m) => m.name === 'v')?.definition).toBe('CREATE VIEW `shop`.`v` AS select 1');
    expect(s.modules.find((m) => m.name === 'calc')?.definition).toBe(
      'CREATE FUNCTION `shop`.`calc`(IN `x` int) RETURNS int\nBEGIN RETURN x; END',
    );
    expect(s.modules.find((m) => m.name === 'ext')?.definition).toBeNull();
    expect(s.columns[1]?.nullable).toBe(true);
  });

  it('repeats bound schema parameters for each UNION branch', async () => {
    const r = replay(rules);
    await readMysqlCatalog(r, { schemas: ['shop'], maxObjects: 100 });
    const objects = r.calls.find((c) => c.sql.includes('UNION ALL'));
    expect(objects?.params).toEqual(['shop', 'shop']);
    expect(objects?.sql.match(/\?/g)).toHaveLength(2);
  });

  it('quotes backticks in routine names', () => {
    expect(mysqlRoutineDefinition('s', 'a`b', 'PROCEDURE', null, 'BEGIN END', [])).toBe('CREATE PROCEDURE `s`.`a``b`()\nBEGIN END');
  });
});

describe('snowflake catalog reader', () => {
  const rules: Rule[] = [
    [/CURRENT_VERSION/, [['8.1']]],
    [/CURRENT_DATABASE/, [['ANALYTICS']]],
    [/UNION ALL/, [['PUBLIC', 'ORDERS', 'U'], ['PUBLIC', 'V1', 'V'], ['PUBLIC', 'F1', 'FN']]],
    [/INFORMATION_SCHEMA\.COLUMNS/, [
      ['PUBLIC', 'ORDERS', 'ID', 'NUMBER', null, '38', '0', 'NO'],
      ['PUBLIC', 'ORDERS', 'N', 'TEXT', '16777216', null, null, 'YES'],
    ]],
    [/SHOW IMPORTED KEYS/, [
      ['', '', 'PUBLIC', 'CUST', 'ID', '', 'PUBLIC', 'ORDERS', 'CUST_ID', '1', '', '', 'FK1'],
    ]],
    [/INFORMATION_SCHEMA\.VIEWS/, [['PUBLIC', 'V1', ' select 1 ']]],
    [/INFORMATION_SCHEMA\.FUNCTIONS/, [
      ['PUBLIC', 'F1', '(X NUMBER)', 'NUMBER', 'SQL', 'x + 1'],
      ['PUBLIC', 'F1', '(X TEXT)', 'TEXT', 'SQL', 'x'],
    ]],
    [/INFORMATION_SCHEMA\.PROCEDURES WHERE/, []],
    [/ROW_COUNT/, [['PUBLIC', 'ORDERS', '9']]],
  ];

  it('maps string-typed SQL API rows and keeps only the first overload', async () => {
    const s = await readSnowflakeCatalog(replay(rules), { schemas: [], maxObjects: 100 });
    expect(s.dialect).toBe('snowflake');
    expect(s.columns.map((c) => c.dataType)).toEqual(['number(38,0)', 'varchar(16777216)']);
    expect(s.modules.filter((m) => m.name === 'F1')).toHaveLength(1);
    expect(s.modules.find((m) => m.name === 'V1')?.definition).toBe('select 1');
    expect(s.foreignKeys[0]).toMatchObject({ name: 'FK1', parentTable: 'ORDERS', refTable: 'CUST', columns: ['CUST_ID'] });
    expect(s.rowCounts[0]?.rows).toBe(9);
  });

  it('upper-cases bound schema filters and tolerates a failing SHOW', async () => {
    const base = replay(rules);
    const run: CatalogRunner['run'] = async (sql, params) => {
      if (sql.startsWith('SHOW')) throw new CatalogReadError('internal');
      return base.run(sql, params);
    };
    await readSnowflakeCatalog({ run }, { schemas: ['public'], maxObjects: 100 });
    expect(base.calls.find((c) => c.sql.includes('UNION ALL'))?.params).toEqual(['PUBLIC', 'PUBLIC', 'PUBLIC']);
    const s = await readSnowflakeCatalog({ run }, { schemas: [], maxObjects: 100 });
    expect(s.foreignKeys).toEqual([]);
  });

  it('formats types', () => {
    expect(formatSnowflakeType('TIMESTAMP_NTZ', null, null, null)).toBe('timestamp_ntz');
  });
});

function fakeConnector(handler: (q: CompiledQuery, o: ExecuteOptions) => Promise<RawResult>): Connector {
  return { dialect: 'postgres', execute: handler };
}

describe('catalog runner', () => {
  it('uses the catalog row cap, a 15 s statement timeout and the connector for every statement', async () => {
    const seen: ExecuteOptions[] = [];
    const runner = createCatalogRunner(
      fakeConnector(async (_q, o) => {
        seen.push(o);
        return { columns: ['a'], rows: [['x']], truncated: false };
      }),
    );
    expect(await runner.run('select 1', [1])).toEqual([['x']]);
    expect(seen[0]?.timeoutMs).toBe(15_000);
    expect(seen[0]?.maxRows).toBeGreaterThan(5_000);
  });

  it('maps a truncated result to catalog_too_large', async () => {
    const runner = createCatalogRunner(fakeConnector(async () => ({ columns: [], rows: [], truncated: true })));
    await expect(runner.run('select 1')).rejects.toMatchObject({ code: 'catalog_too_large' });
  });

  it('stops at the 35 s total budget and shrinks the last statement timeout', async () => {
    let t = 0;
    const seen: number[] = [];
    const runner = createCatalogRunner(
      fakeConnector(async (_q, o) => {
        seen.push(o.timeoutMs);
        t += 20_000;
        return { columns: [], rows: [], truncated: false };
      }),
      { now: () => t },
    );
    await runner.run('a');
    await runner.run('b');
    expect(seen).toEqual([15_000, 15_000]);
    t = 30_000;
    await runner.run('c');
    expect(seen[2]).toBe(5_000);
    await expect(runner.run('d')).rejects.toMatchObject({ code: 'catalog_timeout' });
  });

  it('counts the budget from startedAt, so time spent before the runner existed is included', async () => {
    const seen: number[] = [];
    const runner = createCatalogRunner(
      fakeConnector(async (_q, o) => {
        seen.push(o.timeoutMs);
        return { columns: [], rows: [], truncated: false };
      }),
      { now: () => 30_000, startedAt: 0 },
    );
    await runner.run('a');
    expect(seen).toEqual([5_000]);
    const late = createCatalogRunner(fakeConnector(async () => ({ columns: [], rows: [], truncated: false })), {
      now: () => 35_000,
      startedAt: 0,
    });
    await expect(late.run('a')).rejects.toMatchObject({ code: 'catalog_timeout' });
  });

  it('maps connector errors to coded errors without driver text', async () => {
    const runner = createCatalogRunner(
      fakeConnector(async () => {
        throw new DatasourceError('datasource_auth_failed');
      }),
    );
    await expect(runner.run('x')).rejects.toMatchObject({ code: 'datasource_auth_failed', message: 'datasource_auth_failed' });
    const t = createCatalogRunner(
      fakeConnector(async () => {
        throw new DatasourceError('query_timeout');
      }),
    );
    await expect(t.run('x')).rejects.toMatchObject({ code: 'catalog_timeout' });
    const u = createCatalogRunner(
      fakeConnector(async () => {
        throw new Error('password=hunter2');
      }),
    );
    await expect(u.run('x')).rejects.toMatchObject({ code: 'internal', message: 'internal' });
  });
});

describe('readCatalog caps', () => {
  const connector = (modules: number, definitionBytes = 10) =>
    fakeConnector(async (q) => {
      const sql = q.sql;
      if (/version\(\)/.test(sql)) return { columns: [], rows: [['v']], truncated: false };
      if (/current_database/.test(sql)) return { columns: [], rows: [['d']], truncated: false };
      if (/CASE c\.relkind/.test(sql)) {
        return { columns: [], rows: Array.from({ length: modules }, (_, i) => ['s', `m${i}`, 'V']), truncated: false };
      }
      if (/pg_get_viewdef/.test(sql)) {
        return {
          columns: [],
          rows: Array.from({ length: modules }, (_, i) => ['s', `m${i}`, 'x'.repeat(definitionBytes)]),
          truncated: false,
        };
      }
      return { columns: [], rows: [], truncated: false };
    });

  it('returns json and counts under the caps', async () => {
    const r = await readCatalog(connector(3), 'postgres', { maxObjects: 100 });
    expect(r.objectCount).toBe(3);
    expect(r.moduleCount).toBe(3);
    expect(r.bytes).toBe(Buffer.byteLength(r.json));
    expect(CatalogSnapshot.safeParse(JSON.parse(r.json)).success).toBe(true);
  });

  it('rejects more than 5,000 modules even when the plan allows more objects', async () => {
    await expect(readCatalog(connector(5_001), 'postgres', { maxObjects: 20_000 })).rejects.toBeInstanceOf(CatalogReadError);
  });

  it('counts triggers toward the module cap', async () => {
    const base = connector(4_999);
    const withTriggers = fakeConnector(async (q, o) =>
      q.sql.includes('pg_trigger')
        ? {
            columns: [],
            rows: ['a', 'b'].map((t) => ['s', 't', t, 5, 'O', 's', 'f', 'plpgsql', null, null]),
            truncated: false,
          }
        : base.execute(q, o),
    );
    await expect(readCatalog(withTriggers, 'postgres', { maxObjects: 20_000 })).rejects.toMatchObject({
      code: 'catalog_too_large',
    });
  });

  it('rejects a snapshot over 20 MiB', async () => {
    await expect(readCatalog(connector(5, 5 * 1024 * 1024), 'postgres', { maxObjects: 100 })).rejects.toMatchObject({
      code: 'catalog_too_large',
    });
  });
});

describe('primary and foreign keys', () => {
  const head: Record<string, Rule[]> = {
    postgres: [[/contype = 'p'/, [['s', 't', 'b'], ['s', 't', 'a']]], [/contype = 'f'/, [['fk', 's', 't', 's', 'p', 'a', 'x'], ['fk', 's', 't', 's', 'p', 'b', 'y']]]],
    mssql: [[/sys\.key_constraints/, [['s', 't', 'b'], ['s', 't', 'a']]], [/sys\.foreign_keys/, [['fk', 's', 't', 's', 'p', 'a', 'x'], ['fk', 's', 't', 's', 'p', 'b', 'y']]]],
    mysql: [[/CONSTRAINT_NAME = 'PRIMARY'/, [['s', 't', 'b'], ['s', 't', 'a']]], [/REFERENCED_COLUMN_NAME/, [['fk', 's', 't', 's', 'p', 'a', 'x'], ['fk', 's', 't', 's', 'p', 'b', 'y']]]],
    // SHOW output is not in key order; the reader sorts by key_sequence.
    snowflake: [
      [/SHOW PRIMARY KEYS/, [['', 'db', 's', 't', 'a', '2'], ['', 'db', 's', 't', 'b', '1'], ['', 'db', 'other', 't', 'z', '1']]],
      [/SHOW IMPORTED KEYS/, [
        ['', 'db', 's', 'p', 'y', 'db', 's', 't', 'b', '2', '', '', 'fk'],
        ['', 'db', 's', 'p', 'x', 'db', 's', 't', 'a', '1', '', '', 'fk'],
      ]],
    ],
  };
  const readers = { postgres: readPostgresCatalog, mssql: readMssqlCatalog, mysql: readMysqlCatalog, snowflake: readSnowflakeCatalog };

  for (const [name, read] of Object.entries(readers)) {
    it(`${name}: reads keys in order into a v4 snapshot`, async () => {
      const r = replay([...(head[name] ?? []), [/./, []]]);
      const s = await read(r, { schemas: ['s'], maxObjects: 10 });
      expect(CatalogSnapshot.safeParse(s).success).toBe(true);
      expect(s).toMatchObject({
        formatVersion: 4,
        primaryKeys: [{ schema: 's', table: 't', columns: ['b', 'a'] }],
        foreignKeys: [{ name: 'fk', parentTable: 't', refTable: 'p', columns: ['a', 'b'], refColumns: ['x', 'y'] }],
      });
      for (const c of r.calls) expect(c.sql.trim()).toMatch(/^(SET LOCK_TIMEOUT 5000; )?(SELECT|SHOW)\b/);
    });
  }

  it('goes on without primary keys when their query fails, but not past the time budget', async () => {
    const failing = (error: Error) => {
      const inner = replay([[/./, []]]);
      return {
        run: async (sql: string, params?: readonly unknown[]) => {
          if (sql.includes('sys.key_constraints')) throw error;
          return inner.run(sql, params);
        },
      };
    };
    const opts = { schemas: [], maxObjects: 10 };
    expect((await readMssqlCatalog(failing(new Error('denied')), opts)).formatVersion).toBe(2);
    await expect(readMssqlCatalog(failing(new CatalogReadError('catalog_timeout')), opts)).rejects.toMatchObject({ code: 'catalog_timeout' });
  });
});
