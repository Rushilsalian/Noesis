// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const q: string;
export async function f() {
  await client.query(`${q}`);
}
