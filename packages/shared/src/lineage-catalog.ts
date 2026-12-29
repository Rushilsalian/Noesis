import { z } from 'zod';
import { LineageDialect, LineageTriggerEvent, LineageTriggerTiming } from './lineage';

/**
 * Offline catalog snapshot (`catalog.json`). Zod mirror of
 * tools/lineage-cli/src/noesis_lineage/catalog/snapshot.py.
 * formatVersion 2 adds `dialect` and 3 adds `triggers`,
 * 4 adds `primaryKeys` and the foreign keys' `refColumns`; older versions are still accepted.
 */

export const CATALOG_MAX_OBJECTS = 100_000;

const Name = z.string();

export const CatalogObject = z.strictObject({
  schema: Name,
  name: Name,
  /** sys.objects-style type code, e.g. 'U', 'V', 'P', 'FN'. */
  type: z.string().min(1).max(8),
});
export type CatalogObject = z.infer<typeof CatalogObject>;

export const CatalogColumn = z.strictObject({
  schema: Name,
  table: Name,
  name: Name,
  dataType: z.string(),
  nullable: z.boolean(),
});
export type CatalogColumn = z.infer<typeof CatalogColumn>;

export const CatalogModule = z.strictObject({
  schema: Name,
  name: Name,
  definition: z.string().nullable().optional(),
});
export type CatalogModule = z.infer<typeof CatalogModule>;

export const CatalogDependency = z.strictObject({
  referencingSchema: Name,
  referencingName: Name,
  referencedServer: z.string().nullable().optional(),
  referencedDatabase: z.string().nullable().optional(),
  referencedSchema: z.string().nullable().optional(),
  referencedName: Name,
});
export type CatalogDependency = z.infer<typeof CatalogDependency>;

export const CatalogForeignKey = z.strictObject({
  name: Name,
  parentSchema: Name,
  parentTable: Name,
  refSchema: Name,
  refTable: Name,
  columns: z.array(z.string()),
});
export type CatalogForeignKey = z.infer<typeof CatalogForeignKey>;

/** Version 4: `refColumns` pairs with `columns` by position. */
export const CatalogForeignKeyV4 = CatalogForeignKey.extend({
  refColumns: z.array(z.string()).optional(),
});
export type CatalogForeignKeyV4 = z.infer<typeof CatalogForeignKeyV4>;

export const CatalogPrimaryKey = z.strictObject({
  schema: Name,
  table: Name,
  /** In key order. */
  columns: z.array(z.string()),
});
export type CatalogPrimaryKey = z.infer<typeof CatalogPrimaryKey>;

export const CatalogSynonym = z.strictObject({
  schema: Name,
  name: Name,
  baseObjectName: z.string(),
});
export type CatalogSynonym = z.infer<typeof CatalogSynonym>;

export const CatalogRowCount = z.strictObject({
  schema: Name,
  name: Name,
  rows: z.number().int().min(0),
});
export type CatalogRowCount = z.infer<typeof CatalogRowCount>;

export const CatalogTrigger = z.strictObject({
  schema: Name,
  /** Node name: `trigger` (SQL Server) or `table.trigger` (PostgreSQL). */
  name: Name,
  parentSchema: Name,
  parentName: Name,
  timing: LineageTriggerTiming,
  events: z.array(LineageTriggerEvent).max(4),
  enabled: z.boolean(),
  /** SQL Server body; null when encrypted or when the body is a PostgreSQL function. */
  definition: z.string().nullable().optional(),
  /** Set when the body is not SQL, for example `clr` or `c`. */
  language: z.string().optional(),
  functionSchema: z.string().optional(),
  functionName: z.string().optional(),
  oldTable: z.string().optional(),
  newTable: z.string().optional(),
});
export type CatalogTrigger = z.infer<typeof CatalogTrigger>;

const snapshotBody = {
  serverVersion: z.string().optional(),
  databaseName: z.string().optional(),
  objects: z.array(CatalogObject).max(CATALOG_MAX_OBJECTS).default([]),
  columns: z.array(CatalogColumn).default([]),
  modules: z.array(CatalogModule).default([]),
  dependencies: z.array(CatalogDependency).default([]),
  foreignKeys: z.array(CatalogForeignKey).default([]),
  synonyms: z.array(CatalogSynonym).default([]),
  rowCounts: z.array(CatalogRowCount).default([]),
};

export const CatalogSnapshotV1 = z.strictObject({ formatVersion: z.literal(1), ...snapshotBody });
export type CatalogSnapshotV1 = z.infer<typeof CatalogSnapshotV1>;

export const CatalogSnapshotV2 = z.strictObject({
  formatVersion: z.literal(2),
  dialect: LineageDialect,
  ...snapshotBody,
});
export type CatalogSnapshotV2 = z.infer<typeof CatalogSnapshotV2>;

export const CatalogSnapshotV3 = z.strictObject({
  formatVersion: z.literal(3),
  dialect: LineageDialect.optional(),
  ...snapshotBody,
  triggers: z.array(CatalogTrigger).max(CATALOG_MAX_OBJECTS).default([]),
});
export type CatalogSnapshotV3 = z.infer<typeof CatalogSnapshotV3>;

export const CatalogSnapshotV4 = z.strictObject({
  formatVersion: z.literal(4),
  dialect: LineageDialect.optional(),
  ...snapshotBody,
  foreignKeys: z.array(CatalogForeignKeyV4).default([]),
  triggers: z.array(CatalogTrigger).max(CATALOG_MAX_OBJECTS).default([]),
  primaryKeys: z.array(CatalogPrimaryKey).max(CATALOG_MAX_OBJECTS).default([]),
});
export type CatalogSnapshotV4 = z.infer<typeof CatalogSnapshotV4>;

export const CatalogSnapshot = z.discriminatedUnion('formatVersion', [
  CatalogSnapshotV1,
  CatalogSnapshotV2,
  CatalogSnapshotV3,
  CatalogSnapshotV4,
]);
export type CatalogSnapshot = z.infer<typeof CatalogSnapshot>;
