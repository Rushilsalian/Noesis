export function f(conn: { query(s: string, v: unknown[]): unknown }, v: unknown[]) {
  return conn.query('select ?', v);
}
