// Fixture for scripts/check-no-string-sql.test.mjs (not compiled).
declare const n: number; declare const log: (s: string) => void;
export function f() {
  log(`selected ${n} rows from cache`);
  log("update " + n + " items");
  throw new Error(`could not delete ${n}`);
}
