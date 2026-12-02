// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const o: { table?: string };
const MAX_COLUMNS = 5000;
export async function f() {
  const sqlText = `select a from t where b = $1 limit ${MAX_COLUMNS + 1}`;
  const more = `select a from t where c = ?${o.table !== undefined ? " and d = ?" : ""}`;
  await client.query(sqlText, ["x"]);
  await client.query(more, ["x"]);
}
