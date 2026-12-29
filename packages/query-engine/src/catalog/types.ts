import { CatalogSnapshotV2, CatalogSnapshotV3, CatalogSnapshotV4, type CatalogForeignKeyV4, type CatalogPrimaryKey } from '@noesis/shared';
import type { DatasourceErrorCode } from '../connectors/errors';

/** Spec section 5.3 caps. The row cap replaces the connectors' 5,000-row cap on this path only. */
/** Leaves room for connect, parse and persist inside the route's maxDuration of 60 s. */
export const CATALOG_STATEMENT_TIMEOUT_MS = 15_000;
export const CATALOG_TOTAL_BUDGET_MS = 35_000;
export const CATALOG_MAX_MODULES = 5_000;
export const CATALOG_MAX_BYTES = 20 * 1024 * 1024;
/** Catalog queries return one row per column/dependency, so this is far above the 5,000-row query cap. */
export const CATALOG_ROW_CAP = 400_000;

export type CatalogErrorCode = 'catalog_too_large' | 'catalog_timeout' | DatasourceErrorCode;

/** Never carries object names, SQL or driver text; `message` is fixed per code. */
export class CatalogReadError extends Error {
  constructor(readonly code: CatalogErrorCode) {
    super(
      code === 'catalog_too_large'
        ? 'The catalog is too large for a hosted scan. Use the free CLI instead.'
        : code === 'catalog_timeout'
          ? 'Reading the catalog took too long.'
          : code,
    );
    this.name = 'CatalogReadError';
  }
}

export type Row = readonly unknown[];

/** Runs one fixed, parameterised catalog SELECT. Values are only ever bound parameters. */
export interface CatalogRunner {
  run(sql: string, params?: readonly unknown[]): Promise<Row[]>;
}

export interface CatalogReadOptions {
  /** Bound schema filters; empty reads every non-system schema. */
  schemas: readonly string[];
  /** The plan's `maxObjectsPerScan`. */
  maxObjects: number;
}

export type HostedCatalogSnapshot = CatalogSnapshotV2 | CatalogSnapshotV3 | CatalogSnapshotV4;

export type CatalogReader = (run: CatalogRunner, opts: CatalogReadOptions) => Promise<HostedCatalogSnapshot>;

export const str = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (v instanceof Uint8Array) return Buffer.from(v).toString('utf8');
  return String(v);
};
export const text = (v: unknown): string | null => (v === null || v === undefined ? null : str(v));
export const int = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
};

/** Object type codes whose definition is a module (views, procedures, functions). */
export const MODULE_TYPE_CODES: ReadonlySet<string> = new Set(['V', 'P', 'FN', 'IF', 'TF']);

/** Throws `catalog_too_large` when the object count passes the plan cap or the module count the hard cap. */
export function assertWithinCaps(objects: readonly { type: string }[], maxObjects: number): void {
  if (objects.length > maxObjects) throw new CatalogReadError('catalog_too_large');
  let modules = 0;
  for (const o of objects) if (MODULE_TYPE_CODES.has(o.type)) modules += 1;
  if (modules > CATALOG_MAX_MODULES) throw new CatalogReadError('catalog_too_large');
}

/** `AND col IN (?, ?)` style list; only the placeholder text is interpolated. */
export function placeholders(count: number, make: (i: number) => string): string {
  return Array.from({ length: count }, (_, i) => make(i + 1)).join(', ');
}

/** The lowest version that holds the data: 4 for keys, 3 for triggers, else 2. */
export function parseSnapshot(
  body: Omit<CatalogSnapshotV4, 'formatVersion'>,
): HostedCatalogSnapshot {
  const { triggers, primaryKeys, ...rest } = body;
  if (primaryKeys.length > 0 || rest.foreignKeys.some((f) => f.refColumns !== undefined)) {
    return CatalogSnapshotV4.parse({ formatVersion: 4, ...body });
  }
  if (triggers.length === 0) return CatalogSnapshotV2.parse({ formatVersion: 2, ...rest });
  return CatalogSnapshotV3.parse({ formatVersion: 3, ...rest, triggers });
}

/** Groups `(name, schema, table, ref schema, ref table, column, ref column)` rows, which come in key order. */
export function foreignKeysOf(rows: Iterable<Row>): CatalogForeignKeyV4[] {
  const keys = new Map<string, { head: string[]; columns: string[]; refColumns: string[] }>();
  for (const r of rows) {
    const head = [r[0], r[1], r[2], r[3], r[4]].map(str);
    const id = head.join('\u0000');
    const entry = keys.get(id) ?? { head, columns: [], refColumns: [] };
    entry.columns.push(str(r[5]));
    entry.refColumns.push(str(r[6]));
    keys.set(id, entry);
  }
  return [...keys.values()].map(({ head, columns, refColumns }) => ({
    name: head[0] ?? '',
    parentSchema: head[1] ?? '',
    parentTable: head[2] ?? '',
    refSchema: head[3] ?? '',
    refTable: head[4] ?? '',
    columns,
    // Kept only when every referenced column is known, so the two lists always pair up.
    ...(refColumns.every((c) => c !== '') ? { refColumns } : {}),
  }));
}

/** Groups `(schema, table, column)` rows, which come in key order. */
export function primaryKeysOf(rows: Iterable<Row>): CatalogPrimaryKey[] {
  const keys = new Map<string, CatalogPrimaryKey>();
  for (const r of rows) {
    const id = `${str(r[0])}\u0000${str(r[1])}`;
    const entry = keys.get(id) ?? { schema: str(r[0]), table: str(r[1]), columns: [] };
    entry.columns.push(str(r[2]));
    keys.set(id, entry);
  }
  return [...keys.values()];
}

/** Rows of an optional query, or none when it fails: the rest of the graph is still worth having. Caps still apply. */
export async function runOptional(
  db: CatalogRunner,
  what: 'triggers' | 'primary_keys' | 'foreign_keys',
  sql: string,
  params: readonly unknown[] = [],
): Promise<Row[]> {
  try {
    return await db.run(sql, params);
  } catch (e) {
    if (e instanceof CatalogReadError && (e.code === 'catalog_too_large' || e.code === 'catalog_timeout')) throw e;
    console.warn(JSON.stringify({ event: `catalog_${what}_unavailable` }));
    return [];
  }
}
