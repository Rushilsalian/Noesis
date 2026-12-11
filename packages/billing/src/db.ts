import type { createServiceSupabase } from '@noesis/db/service';

/** Typed service-role client (generated types). Callers MUST check session and workspace role first. */
export type Db = ReturnType<typeof createServiceSupabase>;
