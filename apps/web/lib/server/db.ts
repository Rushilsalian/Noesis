import { createServiceSupabase } from '@noesis/db/service';

/** Typed service-role client (generated types). Callers MUST check session and membership first. */
export type Db = ReturnType<typeof createServiceSupabase>;

export function getDb(): Db {
  return createServiceSupabase();
}
