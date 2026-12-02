import { describe, expect, it } from 'vitest';
import type { CompiledQuery, Connector, LoadedDatasource } from '../types';
import { buildIntrospectQuery } from './introspect';
import { createVerifySource } from './verify-source';

function ds(type: 'postgres' | 'demo'): LoadedDatasource {
  return {
    id: 'id',
    workspaceId: 'ws',
    type,
    config: type === 'demo' ? { type: 'demo' } : {
      type: 'postgres',
      host: 'h.example.com',
      port: 5432,
      database: 'd',
      user: 'u',
      ssl: { mode: 'verify-full' },
    },
    configVersion: 1,
    status: 'active',
    secretCiphertext: null,
    secretKeyVersion: null,
  };
}

function connectorReturning(rows: unknown[][], seen: CompiledQuery[] = []): Connector {
  return {
    dialect: 'postgres',
    execute: async (q) => {
      seen.push(q);
      return { columns: [], rows, truncated: false };
    },
  };
}

const r = (s: string, t: string, c: string) => [s, t, 'BASE TABLE', c, 'integer', 'NO'];

describe('createVerifySource', () => {
  it('ok when the table and all columns exist, using a bound table filter', async () => {
    const seen: CompiledQuery[] = [];
    const verify = createVerifySource(async () => connectorReturning([r('public', 't', 'a'), r('public', 't', 'b')], seen));
    expect(await verify(ds('postgres'), { schema: 'public', table: 't' }, ['a', 'b'])).toEqual({ ok: true });
    expect(seen[0]?.parameters).toEqual(['public', 't']);
    expect(seen[0]?.sql).not.toContain("'t'");
  });
  it('reports missing columns', async () => {
    const verify = createVerifySource(async () => connectorReturning([r('public', 't', 'a')]));
    expect(await verify(ds('postgres'), { schema: 'public', table: 't' }, ['a', 'zzz', 'zzz'])).toEqual({
      ok: false,
      missing: ['zzz'],
    });
  });
  it("reports ['*'] when the table is missing", async () => {
    const verify = createVerifySource(async () => connectorReturning([]));
    expect(await verify(ds('postgres'), { schema: 'public', table: 'nope' }, ['a'])).toEqual({
      ok: false,
      missing: ['*'],
    });
  });
  it('demo can only verify the two demo tables', async () => {
    const verify = createVerifySource(async () =>
      connectorReturning([r('pg_catalog', 'pg_authid', 'rolpassword'), r('public', 'noesis_demo_orders', 'order_id')]),
    );
    expect(await verify(ds('demo'), { schema: 'pg_catalog', table: 'pg_authid' }, ['rolpassword'])).toEqual({
      ok: false,
      missing: ['*'],
    });
    expect(await verify(ds('demo'), { schema: 'public', table: 'noesis_demo_orders' }, ['order_id'])).toEqual({ ok: true });
  });
});

describe('targeted introspection queries', () => {
  it('binds schema and table per dialect', () => {
    expect(buildIntrospectQuery({ type: 'postgres', schema: 's', table: 't' }).parameters).toEqual(['s', 't']);
    expect(buildIntrospectQuery({ type: 'mysql', database: 'd', schema: 'd', table: 't' }).parameters).toEqual(['d', 't']);
    const ms = buildIntrospectQuery({ type: 'mssql', schema: 's', table: 't' });
    expect(ms.parameters).toEqual(['s', 't']);
    expect(ms.sql).toContain('o.name = @2');
  });
});
