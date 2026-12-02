// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const t: string;
export const q = "select * from x where a = " + `${t}`;
