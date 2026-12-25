import { vi } from 'vitest';
import { createHash } from 'node:crypto';
import type { DatasourceRow } from '@noesis/query-engine/datasources';
import { PARSE_JOB_MAX_MODULES } from '@noesis/shared';
import type { ScanPorts, ScanStorage, Tx } from './ports';
import type { ScanRow } from './service';

/** Test-only: an in-memory emulation of the SQL the scan service sends, plus fake Storage and fetch. */
export const USER = '11111111-1111-4111-8111-111111111111';
export const OTHER_USER = '22222222-2222-4222-8222-222222222222';
export const WS = '33333333-3333-4333-8333-333333333333';
export const OTHER_WS = '44444444-4444-4444-8444-444444444444';
export const DS = '55555555-5555-4555-8555-555555555555';
export const SCAN = '66666666-6666-4666-8666-666666666666';

export const GRAPH = {
  schemaVersion: 1,
  meta: {
    toolVersion: '0.2.0',
    scannedAt: '2026-12-11T00:00:00+00:00',
    serverVersionHash: 'a'.repeat(64),
    databaseHash: 'b'.repeat(64),
    objectCounts: { tables: 1, views: 0, procedures: 0, functions: 0 },
    parseSummary: { ok: 0, partial: 0, failed: 0 },
  },
  nodes: [{ id: '[dbo].[orders]', type: 'table', schema: 'dbo', name: 'orders' }],
  edges: [],
  rules: [],
};

export const bytesOf = (v: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(v));
export const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

export interface World {
  /** user id -> workspace id -> role */
  members: Record<string, Record<string, string>>;
  scans: Map<string, ScanRow>;
  subscriptions: { plan: string; status: string }[];
  /** value of noesis_lineage_user_free_hosted_scans for the caller */
  userFreeScans: number;
  datasourceCount: number;
  datasource: DatasourceRow | null;
  /** SQL text of every statement, for ordering assertions */
  sql: string[];
  files: Map<string, Uint8Array>;
  /** scan id -> last-progress time used by the stale emulation (only listed scans can go stale) */
  stale: Map<string, Date>;
  audits: { action: string; metadata: Record<string, unknown> }[];
  now: Date;
  /** scan id -> when the parse claim was taken */
  /** Like Postgres: `now()` has microseconds (`micros`), which a JS Date read back cannot carry. */
  parseClaims: Map<string, { at: Date; micros: number }>;
  /** scan id -> `updated_at` of the last `reading` write (absent = just now) */
  readingAt: Map<string, Date>;
  /** rate-limit buckets that answer `false` */
  limited: Set<string>;
  /** options passed to every `signedUploadUrl` call */
  uploadOpts: { path: string; upsert: boolean }[];
}

export function datasourceRow(over: Partial<DatasourceRow> = {}): DatasourceRow {
  return {
    id: DS,
    workspace_id: WS,
    name: 'prod',
    type: 'postgres',
    status: 'active',
    config: {
      type: 'postgres',
      host: 'db.example.com',
      port: 5432,
      database: 'app',
      user: 'ro',
      ssl: { mode: 'require' },
    },
    secret_ciphertext: 'ct',
    secret_key_version: 1,
    config_version: 1,
    last_tested_at: null,
    last_error: null,
    write_access_accepted: false,
    ...over,
  } as DatasourceRow;
}

export function scanRow(over: Partial<ScanRow> = {}): ScanRow {
  const id = over.id ?? SCAN;
  const ws = over.workspace_id ?? WS;
  return {
    id,
    workspace_id: ws,
    created_by: USER,
    datasource_id: DS,
    origin: 'hosted',
    label: 'nightly',
    dialect: 'postgres',
    status: 'queued',
    error_code: null,
    storage_path: `scans/${ws}/${id}.json`,
    catalog_path: `catalogs/${ws}/${id}.json`,
    size_bytes: null,
    sha256: null,
    schema_version: 1,
    object_count: null,
    parse_summary: null,
    created_at: new Date('2026-12-11T00:00:00Z'),
    finished_at: null,
    expires_at: new Date('2027-01-01T00:00:00Z'),
    ...over,
  };
}

export function makeWorld(over: Partial<World> = {}): World {
  return {
    members: { [USER]: { [WS]: 'editor' } },
    scans: new Map(),
    subscriptions: [],
    userFreeScans: 0,
    datasourceCount: 1,
    datasource: datasourceRow(),
    sql: [],
    files: new Map(),
    stale: new Map(),
    audits: [],
    now: new Date('2026-12-11T10:00:00Z'),
    parseClaims: new Map(),
    readingAt: new Map(),
    limited: new Set(),
    uploadOpts: [],
    ...over,
  };
}

const ACTIVE = new Set(['queued', 'reading', 'parsing']);

function usage(w: World, ws: string, monthStart: Date) {
  const all = [...w.scans.values()].filter((s) => s.workspace_id === ws);
  const hosted = all.filter(
    (s) =>
      s.origin === 'hosted' &&
      new Date(s.created_at) >= monthStart &&
      !(
        s.status === 'failed' &&
        (s.error_code === 'parse_failed' || s.error_code === 'parse_timeout')
      ),
  ).length;
  return {
    hosted_scans_month: hosted,
    datasource_count: w.datasourceCount,
    stored_scan_count: all.filter((s) => s.status !== 'failed').length /* uploading rows count */,
    private_report_count: 0,
    member_count: 1,
  };
}

function apply(row: ScanRow, patch: Partial<ScanRow>): ScanRow {
  Object.assign(row, patch);
  return row;
}

/** A transaction that answers the statements in `service.ts` against `World`. Throws on anything unknown. */
export function makeTx(w: World, userId: string): Tx {
  return {
    async query<R = Record<string, unknown>>(
      text: string,
      values: unknown[] = [],
    ): Promise<{ rows: R[] }> {
      w.sql.push(text.replace(/\s+/g, ' ').trim());
      const rows = (r: unknown[]): { rows: R[] } => ({ rows: r as R[] });
      const visible = (s: ScanRow | undefined): ScanRow | undefined =>
        s && w.members[userId]?.[s.workspace_id] ? s : undefined;

      if (text.includes('pg_advisory_xact_lock')) return rows([]);
      if (text.includes("created_at > now() - interval '1 day'")) {
        const since = w.now.getTime() - 86_400_000;
        const n = [...w.scans.values()].filter(
          (sc) =>
            sc.created_by === String(values[0]) &&
            sc.origin === 'hosted' &&
            new Date(sc.created_at as unknown as string).getTime() > since,
        ).length;
        return rows([{ n }]);
      }
      if (text.includes('select 1 from public.noesis_lineage_scans')) {
        const ws = String(values[0]);
        return rows(
          [...w.scans.values()]
            .filter((s) => s.workspace_id === ws && ACTIVE.has(s.status))
            .slice(0, 1)
            .map(() => ({ '?column?': 1 })),
        );
      }
      if (text.includes('from public.noesis_subscriptions')) {
        return rows(
          w.subscriptions.map((s) => ({
            plan: s.plan,
            target_plan: null,
            status: s.status,
            current_period_end: null,
            current_end: null,
          })),
        );
      }
      if (text.includes('noesis_lineage_usage')) {
        return rows([usage(w, String(values[0]), new Date(String(values[1])))]);
      }
      if (text.includes('noesis_lineage_user_free_hosted_scans'))
        return rows([{ n: w.userFreeScans }]);
      if (text.includes('from public.noesis_workspace_members')) {
        const role = w.members[String(values[1])]?.[String(values[0])];
        return rows(role ? [{ role }] : []);
      }
      if (text.includes("error_code = 'stale_timeout'")) {
        const ws = String(values[0]);
        const cutoff = w.now.getTime() - Number(values[1]) * 60_000;
        const hit = [...w.scans.values()].filter(
          (s) =>
            s.workspace_id === ws &&
            ACTIVE.has(s.status) &&
            (w.stale.get(s.id)?.getTime() ?? Infinity) < cutoff,
        );
        for (const s of hit) apply(s, { status: 'failed', error_code: 'stale_timeout' });
        return rows(hit.map((s) => ({ catalog_path: s.catalog_path })));
      }
      if (
        text.includes(
          "from public.noesis_lineage_scans where workspace_id = $1 and origin = 'upload'",
        ) ||
        (text.includes('count(*)') && text.includes("status = 'uploading'"))
      ) {
        const ws = String(values[0]);
        return rows([
          {
            n: [...w.scans.values()].filter(
              (s) => s.workspace_id === ws && s.origin === 'upload' && s.status === 'uploading',
            ).length,
          },
        ]);
      }

      if (/^\s*insert into public\.noesis_lineage_scans/.test(text)) {
        const [id = '', ws = '', createdBy = ''] = values as string[];
        const origin = text.includes("'hosted'") ? 'hosted' : 'upload';
        if (origin === 'hosted') {
          const active = [...w.scans.values()].some(
            (s) => s.workspace_id === ws && ACTIVE.has(s.status),
          );
          if (active) throw Object.assign(new Error('duplicate key'), { code: '23505' });
        }
        const row =
          origin === 'hosted'
            ? scanRow({
                id,
                workspace_id: ws,
                created_by: createdBy,
                datasource_id: String(values[3]),
                label: String(values[4]),
                dialect: String(values[5]),
                expires_at: new Date(String(values[9])),
                created_at: w.now,
              })
            : scanRow({
                id,
                workspace_id: ws,
                created_by: createdBy,
                origin: 'upload',
                datasource_id: null,
                label: String(values[3]),
                dialect: null,
                status: 'uploading',
                catalog_path: null,
                size_bytes: Number(values[5]),
                sha256: String(values[6]),
                object_count: Number(values[8]),
                expires_at: new Date(String(values[9])),
                created_at: w.now,
              });
        w.scans.set(id as string, row);
        return rows([row]);
      }

      if (
        /from public\.noesis_lineage_scans\s+where id = \$1$/.test(text.replace(/\s+/g, ' ').trim())
      ) {
        const s = visible(w.scans.get(String(values[0])));
        return rows(s ? [s] : []);
      }
      if (text.includes('order by created_at desc')) {
        const ws = String(values[0]);
        return rows([...w.scans.values()].filter((s) => s.workspace_id === ws && visible(s)));
      }

      const id = String(values[0]);
      const ws = String(values[1]);
      const cur = w.scans.get(id);
      const mine = cur && cur.workspace_id === ws ? visible(cur) : undefined;

      if (text.includes('set parse_started_at')) {
        const at = w.parseClaims.get(id)?.at;
        const free = !at || at.getTime() < w.now.getTime() - Number(values[2]) * 1000;
        if (mine && mine.status === 'parsing' && free) {
          const truncated = text.includes("date_trunc('milliseconds', now())");
          w.parseClaims.set(id, { at: w.now, micros: truncated ? 0 : 456 });
          return rows([{ ...mine, parse_started_at: w.now }]);
        }
        return rows([]);
      }
      if (text.includes("set status = 'reading'")) {
        if (text.includes('updated_at <')) {
          // Takeover of a stuck `reading` scan: only when its last write is older than $3 seconds.
          const at = w.readingAt.get(id) ?? w.now;
          const stale = at.getTime() < w.now.getTime() - Number(values[2]) * 1000;
          if (mine && mine.status === 'reading' && stale) {
            w.readingAt.set(id, w.now);
            return rows([apply(mine, { status: 'reading' })]);
          }
          return rows([]);
        }
        if (mine && mine.status === 'queued') {
          w.readingAt.set(id, w.now);
          return rows([apply(mine, { status: 'reading' })]);
        }
        return rows([]);
      }
      if (text.includes("set status = 'parsing'")) {
        return rows(
          mine && mine.status === 'reading'
            ? [apply(mine, { status: 'parsing', object_count: Number(values[2]) })]
            : [],
        );
      }
      if (text.includes("set status = 'failed', error_code = $3")) {
        if (mine && ACTIVE.has(mine.status))
          apply(mine, { status: 'failed', error_code: String(values[2]) });
        return rows([]);
      }
      if (text.includes("set status = 'ready', size_bytes")) {
        const claim = w.parseClaims.get(id);
        // A JS Date parameter has no microseconds, so it only equals a claim stored without them.
        const owned =
          claim !== undefined &&
          claim.micros === 0 &&
          new Date(String(values[8])).getTime() === claim.at.getTime();
        return rows(
          mine && mine.status === 'parsing' && owned
            ? [
                apply(mine, {
                  status: 'ready',
                  size_bytes: Number(values[2]),
                  sha256: String(values[3]),
                  object_count: Number(values[4]),
                  parse_summary: JSON.parse(String(values[5])),
                  catalog_path: (values[7] as string | null) ?? null,
                }),
              ]
            : [],
        );
      }
      if (text.includes("set status = 'ready', object_count")) {
        return rows(
          mine && mine.status === 'uploading'
            ? [apply(mine, { status: 'ready', object_count: Number(values[2]) })]
            : [],
        );
      }
      if (text.includes("set status = 'failed', error_code = 'invalid_graph'")) {
        if (mine && mine.status === 'uploading')
          apply(mine, { status: 'failed', error_code: 'invalid_graph' });
        return rows([]);
      }
      if (text.includes('set label'))
        return rows(mine ? [apply(mine, { label: String(values[2]) })] : []);
      if (/^\s*delete from public\.noesis_lineage_scans/.test(text)) {
        if (mine) w.scans.delete(id);
        return rows([]);
      }
      throw new Error(`unexpected sql: ${text.slice(0, 120)}`);
    },
  };
}

export function makeStorage(w: World): ScanStorage & { removed: string[] } {
  const removed: string[] = [];
  return {
    removed,
    async upload(path, body) {
      w.files.set(path, new TextEncoder().encode(body));
      return true;
    },
    async signedDownloadUrl(path, seconds) {
      return `https://sb.example.com/sign/${path}?s=${seconds}`;
    },
    async signedUploadUrl(path, opts) {
      w.uploadOpts.push({ path, upsert: opts.upsert });
      return { url: `https://sb.example.com/upload/${path}`, token: 'tok' };
    },
    async download(path) {
      return w.files.get(path) ?? null;
    },
    async remove(paths) {
      for (const p of paths) {
        removed.push(p);
        w.files.delete(p);
      }
      return true;
    },
    async list() {
      return [];
    },
  };
}

export interface Harness {
  world: World;
  ports: ScanPorts;
  storage: ReturnType<typeof makeStorage>;
  fetch: ReturnType<typeof vi.fn>;
  readCatalog: ReturnType<typeof vi.fn>;
  getConnector: ReturnType<typeof vi.fn>;
}

export function makeHarness(
  world: World = makeWorld(),
  env: Record<string, string | undefined> = {},
): Harness {
  const storage = makeStorage(world);
  const fetchMock = vi.fn();
  const readCatalog = vi.fn(async () => ({
    snapshot: {} as never,
    json: '{"formatVersion":2}',
    bytes: 19,
    objectCount: 7,
    moduleCount: 2,
  }));
  const getConnector = vi.fn(async () => ({ dialect: 'postgres' as const, execute: vi.fn() }));
  let n = 0;
  const ports: ScanPorts = {
    withRls: async (userId, fn) => fn(makeTx(world, userId)),
    storage,
    loadDatasource: async (ws, id) =>
      world.datasource && world.datasource.workspace_id === ws && world.datasource.id === id
        ? world.datasource
        : null,
    getConnector: getConnector as never,
    readCatalog: readCatalog as never,
    // Like noesis_rate_limit_hit: a window outside 1-3600 s raises, and the real port then fails closed.
    rateLimit: async (bucket, _userId, _limit, windowSeconds) =>
      windowSeconds >= 1 && windowSeconds <= 3600 && !world.limited.has(bucket),
    audit: async (e) => {
      world.audits.push({ action: e.action, metadata: e.metadata });
    },
    fetch: fetchMock as never,
    env: {
      NOESIS_LINEAGE_PARSE_SECRET: 'secret',
      NOESIS_LINEAGE_PARSE_URL: 'http://localhost:3003',
      ...env,
    },
    now: () => world.now,
    newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    log: vi.fn(),
  };
  return { world, ports, storage, fetch: fetchMock, readCatalog, getConnector };
}

export const MAX_MODULES = PARSE_JOB_MAX_MODULES;
