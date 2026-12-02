// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const cols: string[];
export async function f() {
  await client.query(["select", cols.join(","), "from t"].join(" "));
}
