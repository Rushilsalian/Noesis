// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const c: any; declare const t: string;
export async function f() { await c?.query(`select 1 from ${t}`); }
