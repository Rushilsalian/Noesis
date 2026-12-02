// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const req: any; declare const name: string;
export async function f() {
  await req.query("select * from " + name);
}
