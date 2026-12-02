import { createServiceSupabase } from '@noesis/db/service';

/**
 * Narrow structural view of the service-role client for the Embed tables.
 *
 * TODO(regenerate): the Phase 2 migrations are not pushed yet and packages/db/src/types.ts is not
 * regenerated, so the new columns are unknown to the generated types. Once `pnpm db:types` has
 * run, delete this file and use `createServiceSupabase()` directly with the typed client.
 */
export interface DbResult {
  data: unknown;
  error: { code?: string; message?: string } | null;
  count?: number | null;
}

export interface DbQuery extends PromiseLike<DbResult> {
  select(columns?: string, opts?: { count?: 'exact'; head?: boolean }): DbQuery;
  insert(values: unknown): DbQuery;
  update(values: unknown): DbQuery;
  upsert(values: unknown, opts?: { onConflict?: string }): DbQuery;
  delete(): DbQuery;
  eq(col: string, v: unknown): DbQuery;
  in(col: string, v: readonly unknown[]): DbQuery;
  gt(col: string, v: unknown): DbQuery;
  lt(col: string, v: unknown): DbQuery;
  is(col: string, v: unknown): DbQuery;
  order(col: string, opts?: { ascending?: boolean }): DbQuery;
  limit(n: number): DbQuery;
  maybeSingle(): PromiseLike<DbResult>;
  single(): PromiseLike<DbResult>;
}

export interface EmbedDb {
  from(table: string): DbQuery;
}

/** Service-role access: callers MUST have checked session and membership first. */
export function getEmbedDb(): EmbedDb {
  return createServiceSupabase() as unknown as EmbedDb;
}
