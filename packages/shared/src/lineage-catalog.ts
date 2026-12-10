import { z } from 'zod';
import { LineageDialect } from './lineage';

/**
 * Offline catalog snapshot (`catalog.json`). Zod mirror of
 * tools/lineage-cli/src/noesis_lineage/catalog/snapshot.py.
 * formatVersion 2 adds `dialect`; version 1 is still accepted (Python reads both).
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

export const CatalogSnapshot = z.discriminatedUnion('formatVersion', [
  CatalogSnapshotV1,
  CatalogSnapshotV2,
]);
export type CatalogSnapshot = z.infer<typeof CatalogSnapshot>;
