import type { Db } from './db';

type Row = Record<string, unknown>;

/** In-memory stand-in for the service client's query builder, enough for the billing flows. Test-only. */
export function makeFakeBillingDb(
  tables: Record<string, Row[]>,
  opts: { now?: () => Date; rpc?: (fn: string, params: Row) => Promise<{ data: unknown; error: null }> } = {},
): { db: Db; tables: Record<string, Row[]> } {
  const now = opts.now ?? (() => new Date('2026-12-11T00:00:00.000Z'));
  let seq = 1;
  const nextUuid = (): string => `aaaaaaaa-aaaa-4aaa-8aaa-${String(seq++).padStart(12, '0')}`;

  function from(table: string) {
    const rows = (tables[table] ??= []);
    const filters: Array<(r: Row) => boolean> = [];
    let mode: 'select' | 'insert' | 'update' = 'select';
    let patch: Row = {};
    let insertItems: Row[] = [];
    let limitN = Infinity;
    const match = (list: Row[]) => list.filter((r) => filters.every((f) => f(r)));

    const execute = async (): Promise<{ data: unknown; error: null }> => {
      if (mode === 'insert') {
        const created = insertItems.map((item) => {
          const row = {
            id: nextUuid(),
            created_at: now().toISOString(),
            utr: null,
            proof_path: null,
            submitted_at: null,
            decided_at: null,
            decided_by: null,
            decision_reason: null,
            ...item,
          };
          rows.push(row);
          return row;
        });
        return { data: insertItems.length === 1 ? created[0] : created, error: null };
      }
      if (mode === 'update') {
        const hits = match(rows);
        for (const r of hits) Object.assign(r, patch);
        return { data: hits, error: null };
      }
      return { data: match(rows).slice(0, limitN), error: null };
    };

    const chain: Record<string, unknown> = {
      select: () => chain,
      insert(payload: Row | Row[]) {
        mode = 'insert';
        insertItems = Array.isArray(payload) ? payload : [payload];
        return chain;
      },
      update(p: Row) {
        mode = 'update';
        patch = p;
        return chain;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return chain;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return chain;
      },
      not(col: string, op: string, val: unknown) {
        if (op === 'is' && val === null) filters.push((r) => r[col] !== null && r[col] !== undefined);
        return chain;
      },
      lte(col: string, val: string) {
        filters.push((r) => typeof r[col] === 'string' && String(r[col]) <= val);
        return chain;
      },
      gt(col: string, val: string) {
        filters.push((r) => typeof r[col] === 'string' && String(r[col]) > val);
        return chain;
      },
      order: () => chain,
      limit(n: number) {
        limitN = n;
        return chain;
      },
      async single() {
        const res = await execute();
        const first = Array.isArray(res.data) ? res.data[0] : res.data;
        return first ? { data: first, error: null } : { data: null, error: { message: 'not found' } };
      },
      async maybeSingle() {
        const res = await execute();
        const first = Array.isArray(res.data) ? (res.data[0] ?? null) : res.data;
        return { data: first, error: null };
      },
      then(resolve: (v: unknown) => void, reject?: (e: unknown) => void) {
        return execute().then(resolve, reject);
      },
    };
    return chain;
  }

  const storage = {
    from: () => ({
      upload: async (path: string) => ({ data: { path }, error: null }),
      createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://storage.example.com/${path}` }, error: null }),
      remove: async () => ({ data: [], error: null }),
      download: async () => ({ data: null, error: { message: 'not found' } }),
    }),
  };

  const db = {
    from,
    storage,
    rpc: opts.rpc ?? (async () => ({ data: null, error: null })),
  } as unknown as Db;
  return { db, tables };
}
