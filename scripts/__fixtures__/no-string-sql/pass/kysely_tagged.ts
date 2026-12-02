// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const sql: any; declare const col: string; declare const v: string;
export const a = sql`select ${sql.id(col)} from t where x = ${v}`;
export const b = sql<boolean>`${sql.id(col)} = ${v}`;
