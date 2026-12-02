// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const name: string;
export async function f() {
  await client.query(`alter table ${name} add column x int`);
}
