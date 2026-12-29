import { describe, expect, it } from 'vitest';
import { createPgConnector, type PgClientLike, type PgPoolLike } from '../connectors/postgres';
import { createCatalogRunner, readPostgresCatalog } from './index';

/**
 * Fake pg driver: serves a fixed result set through the cursor protocol. Like the real driver, a query without
 * `rowMode: 'array'` yields objects keyed by column name, so duplicate names collapse (the later one wins).
 */
function fakePool(fields: string[], table: unknown[][]): PgPoolLike {
  let served = 0;
  const client: PgClientLike = {
    async query(q) {
      const text = typeof q === 'string' ? q : q.text;
      const m = /^FETCH FORWARD (\d+) FROM/.exec(text);
      if (!m) return { rows: [], fields: [] };
      const slice = table.slice(served, served + Number(m[1]));
      served += slice.length;
      const asArray = typeof q === 'object' && q.rowMode === 'array';
      const rows = asArray
        ? slice
        : slice.map((r) => Object.fromEntries(fields.map((f, i) => [f, r[i]])));
      return { rows, fields: fields.map((name) => ({ name })) };
    },
    release: () => undefined,
  };
  return { connect: async () => client, end: async () => undefined };
}

describe('pg connector row shaping', () => {
  it('keeps both values of columns that share a name', async () => {
    const c = createPgConnector(fakePool(['id', 'id', 'name'], [[1, 2, 'a'], [3, 4, 'b']]));
    const r = await c.execute({ sql: 'select a.id, b.id, name', parameters: [] }, { timeoutMs: 1000, maxRows: 10 });
    expect(r.columns).toEqual(['id', 'id', 'name']);
    expect(r.rows).toEqual([[1, 2, 'a'], [3, 4, 'b']]);
    expect(r.truncated).toBe(false);
  });

  it('still applies the row cap to array rows', async () => {
    const c = createPgConnector(fakePool(['id', 'id'], [[1, 2], [3, 4], [5, 6]]));
    const r = await c.execute({ sql: 'select 1', parameters: [] }, { timeoutMs: 1000, maxRows: 2 });
    expect(r.rows).toEqual([[1, 2], [3, 4]]);
    expect(r.truncated).toBe(true);
  });
});

describe('postgres catalog through the pg connector', () => {
  it('keeps the referenced side of foreign keys and view dependencies distinct from the referencing side', async () => {
    const pool: PgPoolLike = {
      connect: async () => ({
        async query(q) {
          const text = typeof q === 'string' ? q : q.text;
          const m = /^DECLARE noesis_cur NO SCROLL CURSOR FOR ([\s\S]*)$/.exec(text);
          if (m) current = m[1] ?? '';
          if (!/^FETCH/.test(text)) return { rows: [], fields: [] };
          if (fetched) return { rows: [], fields: [] };
          fetched = true;
          // Fields come from the SELECT list's aliases, exactly as the server would name them.
          if (/contype = 'f'/.test(current)) {
            expect(current).toMatch(/AS parent_schema/);
            expect(current).toMatch(/AS ref_schema/);
            return {
              rows: [['fk_o', 'public', 'orders', 'sales', 'cust', 'cust_id', 'id']],
              fields: ['fk_name', 'parent_schema', 'parent_table', 'ref_schema', 'ref_table', 'column_name', 'ref_column_name'].map((name) => ({ name })),
            };
          }
          if (/pg_depend/.test(current)) {
            return {
              rows: [['public', 'v_orders', 'sales', 'orders']],
              fields: ['referencing_schema', 'referencing_name', 'referenced_schema', 'referenced_name'].map((name) => ({ name })),
            };
          }
          return { rows: [], fields: [] };
        },
        release: () => undefined,
      }),
      end: async () => undefined,
    };
    let current = '';
    let fetched = false;
    const origQuery = pool.connect.bind(pool);
    pool.connect = async () => {
      const c = await origQuery();
      const q = c.query.bind(c);
      c.query = async (a, b) => {
        const text = typeof a === 'string' ? a : a.text;
        if (text.startsWith('DECLARE')) fetched = false;
        return q(a, b);
      };
      return c;
    };
    const runner = createCatalogRunner(createPgConnector(pool));
    const snap = await readPostgresCatalog(runner, { schemas: [], maxObjects: 100 });
    expect(snap.foreignKeys[0]).toMatchObject({ parentSchema: 'public', parentTable: 'orders', refSchema: 'sales', refTable: 'cust', columns: ['cust_id'], refColumns: ['id'] });
    expect(snap.dependencies[0]).toMatchObject({
      referencingSchema: 'public',
      referencingName: 'v_orders',
      referencedSchema: 'sales',
      referencedName: 'orders',
    });
  });
});
