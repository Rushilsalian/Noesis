// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const tenant: string;
export async function f() {
  await client.query(`select * from t where tenant_id = ${tenant}`);
}
