// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const sql: any; declare const v: string;
export const a = sql`select ${sql.lit(v)}`;
