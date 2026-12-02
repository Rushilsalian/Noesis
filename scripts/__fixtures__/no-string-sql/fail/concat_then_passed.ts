// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const col: string;
export async function f() {
  const text = "select " + col + " from t";
  await client.query(text);
}
