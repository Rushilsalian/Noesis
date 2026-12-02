// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const tenant: string;
export async function f() {
  await client.query("select * from t where tenant_id = $1", [tenant]);
  await client.query({ text: "select * from t where a = $1", values: [tenant] });
  await client.execute("SET SESSION time_zone = ?", ["+00:00"]);
}
