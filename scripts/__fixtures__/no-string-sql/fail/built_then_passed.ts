// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const tenant: string;
export async function f() {
  const text = `select * from t where tenant_id = ${tenant}`;
  await client.query(text);
}
