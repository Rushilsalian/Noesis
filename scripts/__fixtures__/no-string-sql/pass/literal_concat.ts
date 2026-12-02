// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any;
export async function f() {
  await client.query("select a " + "from t " + "where b = $1", ["x"]);
  await client.query(`select 1`);
}
