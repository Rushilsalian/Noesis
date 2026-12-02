export function f(conn: { query(o: { sql: string; values: unknown[] }): unknown }, v: unknown[]) {
  return conn.query({ sql: 'select ?', values: v });
}
