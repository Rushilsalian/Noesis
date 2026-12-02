// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const conn: any; declare const tenant: string;
export async function f() {
  await conn.execute({ text: `select a from t where b = ${tenant}`, values: [] });
}
