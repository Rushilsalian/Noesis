import type { Readable } from 'node:stream';
import type mysql from 'mysql2/promise';
import { RowBudget } from './limits';

interface CoreQuery {
  on(event: 'fields', fn: (fields: { name: string }[]) => void): unknown;
  stream(opts?: { highWaterMark?: number }): Readable;
}
interface CoreConnection {
  query(opts: { sql: string; values: unknown[]; rowsAsArray: true }): CoreQuery;
}

export interface StreamedRows {
  columns: string[];
  budget: RowBudget;
  /** True when reading stopped early; the connection still has an in-flight result and must be destroyed. */
  aborted: boolean;
}

/**
 * Streams rows from mysql2 and stops (destroying the stream) as soon as maxRows + 1 rows or the
 * byte budget is reached, so a server that ignores LIMIT cannot make us buffer unbounded data.
 *
 * mysql2 can only stream through `query()`, which interpolates values client-side. The caller
 * must first clear NO_BACKSLASH_ESCAPES from the session sql_mode so escaping is exact.
 */
export async function streamMysqlRows(
  conn: mysql.PoolConnection,
  sql: string,
  values: readonly unknown[],
  maxRows: number,
): Promise<StreamedRows> {
  const core = (conn as unknown as { connection: CoreConnection }).connection;
  const query = core.query({ sql, values: values.map((v) => (v === undefined ? null : v)), rowsAsArray: true });
  let columns: string[] = [];
  query.on('fields', (f) => {
    columns = f.map((x) => x.name);
  });
  const stream = query.stream({ highWaterMark: 16 });
  const budget = new RowBudget(maxRows);
  let aborted = false;
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = (err?: unknown) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve();
    };
    stream.on('data', (row: unknown[]) => {
      if (aborted) return;
      if (!budget.push(row)) {
        aborted = true;
        stream.destroy();
        done();
      }
    });
    stream.on('end', () => done());
    stream.on('close', () => done());
    stream.on('error', (e) => done(e));
  });
  return { columns, budget, aborted };
}
