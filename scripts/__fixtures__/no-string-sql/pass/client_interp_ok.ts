export function f(conn: { query(s: string): unknown; execute(o: { sql: string; values: unknown[] }): unknown }, v: unknown[]) {
  conn.query('SET NAMES utf8mb4');
  return conn.execute({ sql: 'select ?', values: v });
}
