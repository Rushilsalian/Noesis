// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const o: { s: string };
export const q = `select a from t where ${o.s} order by a`;
