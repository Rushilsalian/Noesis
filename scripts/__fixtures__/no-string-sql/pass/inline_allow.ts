// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const client: any; declare const probe: string;
export async function f() {
  // no-string-sql: allow -- name validated by /^noesis_ro_probe_[0-9a-f]{8}$/ upstream
  await client.query(`CREATE TABLE ${probe} (x int)`);
}
