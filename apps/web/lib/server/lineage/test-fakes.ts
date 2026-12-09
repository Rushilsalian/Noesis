import { vi } from 'vitest';

/** Test-only fake of the service-role Supabase client (query builder + storage). */
export interface Call {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
  values?: unknown;
  columns?: string;
  filters: [string, unknown][];
}
export interface Reply {
  data?: unknown;
  error?: { code?: string; message?: string } | null;
  count?: number | null;
}

interface Builder extends PromiseLike<{ data: unknown; error: Reply['error']; count: number | null }> {
  select(columns?: string, opts?: unknown): Builder;
  insert(values: unknown): Builder;
  update(values: unknown): Builder;
  delete(): Builder;
  eq(col: string, v: unknown): Builder;
  gt(col: string, v: unknown): Builder;
  gte(col: string, v: unknown): Builder;
  lt(col: string, v: unknown): Builder;
  lte(col: string, v: unknown): Builder;
  in(col: string, v: unknown): Builder;
  is(col: string, v: unknown): Builder;
  order(col: string, opts?: unknown): Builder;
  limit(n: number): Builder;
  maybeSingle(): Promise<{ data: unknown; error: Reply['error']; count: number | null }>;
  single(): Promise<{ data: unknown; error: Reply['error']; count: number | null }>;
}

export function makeFakeService(reply: (call: Call) => Reply) {
  const calls: Call[] = [];
  const storage = {
    createSignedUploadUrl: vi.fn(),
    createSignedUrl: vi.fn(),
    download: vi.fn(),
    remove: vi.fn(),
    list: vi.fn(),
  };
  const rpc = vi.fn();
  const getUserById = vi.fn().mockResolvedValue({
    data: { user: { email: 'user@example.com' } },
    error: null,
  });

  function builder(table: string): Builder {
    const call: Call = { table, op: 'select', filters: [] };
    const run = () => {
      calls.push(call);
      const r = reply(call);
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null, count: r.count ?? null });
    };
    const filter = (name: string) => (col: string, v: unknown) => {
      call.filters.push([`${name}:${col}`, v]);
      return b;
    };
    const b: Builder = {
      select(columns) {
        if (columns !== undefined) call.columns = columns;
        return b;
      },
      insert(values) {
        call.op = 'insert';
        call.values = values;
        return b;
      },
      update(values) {
        call.op = 'update';
        call.values = values;
        return b;
      },
      delete() {
        call.op = 'delete';
        return b;
      },
      eq: filter('eq'),
      gt: filter('gt'),
      gte: filter('gte'),
      lt: filter('lt'),
      lte: filter('lte'),
      in: filter('in'),
      is: filter('is'),
      order: () => b,
      limit: () => b,
      maybeSingle: run,
      single: run,
      then: (onfulfilled, onrejected) => run().then(onfulfilled, onrejected),
    };
    return b;
  }

  return {
    client: {
      from: builder,
      rpc,
      auth: { admin: { getUserById } },
      storage: { from: () => storage },
    },
    getUserById,
    rpc,
    calls,
    storage,
    ops: (table: string, op: Call['op']) => calls.filter((c) => c.table === table && c.op === op),
  };
}

export const USER = '11111111-1111-4111-8111-111111111111';
export const OTHER = '33333333-3333-4333-8333-333333333333';
export const REPORT_ID = '22222222-2222-4222-8222-222222222222';
export const SLUG = 'aB3dE5gH7jK9mN1pQ3sT5u';
export const CLI_TOKEN = `nlc_${'a'.repeat(43)}`;
