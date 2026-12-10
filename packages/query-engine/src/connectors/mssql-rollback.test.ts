import type sql from 'mssql';
import { describe, expect, it } from 'vitest';
import { inRolledBackTransaction, type RollbackOnlyTx } from './mssql';

function fakeTx(opts: { beginFails?: boolean; rollbackFails?: boolean } = {}) {
  const log: string[] = [];
  const req = { tag: 'req' } as unknown as sql.Request;
  const tx: RollbackOnlyTx = {
    begin: async () => {
      log.push('begin');
      if (opts.beginFails) throw Object.assign(new Error('x'), { code: 'ESOCKET' });
    },
    rollback: async () => {
      log.push('rollback');
      if (opts.rollbackFails) throw new Error('already aborted');
    },
    request: () => {
      log.push('request');
      return req;
    },
  };
  return { log, req, make: () => tx };
}

const pool = {} as sql.ConnectionPool;

describe('mssql inRolledBackTransaction', () => {
  it('runs the query inside a transaction and always rolls it back on success', async () => {
    const t = fakeTx();
    const out = await inRolledBackTransaction(pool, async (r) => (r === t.req ? 'rows' : 'wrong'), t.make);
    expect(out).toBe('rows');
    expect(t.log).toEqual(['begin', 'request', 'rollback']);
  });

  it('rolls back and rethrows when the query fails', async () => {
    const t = fakeTx();
    await expect(
      inRolledBackTransaction(pool, async () => {
        throw new Error('query failed');
      }, t.make),
    ).rejects.toThrow('query failed');
    expect(t.log).toEqual(['begin', 'request', 'rollback']);
  });

  it('never commits: a failing rollback (aborted transaction) does not mask the result', async () => {
    const t = fakeTx({ rollbackFails: true });
    await expect(inRolledBackTransaction(pool, async () => 1, t.make)).resolves.toBe(1);
    expect(t.log).not.toContain('commit');
  });

  it('maps a failed BEGIN to a datasource error and runs nothing', async () => {
    const t = fakeTx({ beginFails: true });
    let ran = false;
    await expect(
      inRolledBackTransaction(pool, async () => {
        ran = true;
      }, t.make),
    ).rejects.toMatchObject({ code: 'datasource_unreachable' });
    expect(ran).toBe(false);
    expect(t.log).toEqual(['begin']);
  });
});
