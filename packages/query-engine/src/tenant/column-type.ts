import type { Dataset } from '@noesis/shared';
import type { Dialect } from '../types';

type DeclaredType = NonNullable<Dataset['tenantColumnType']>;

/**
 * Introspected `data_type` names accepted for each declared tenant column type. This closes the
 * MySQL coercion leak (`'12abc' = 12` is true): the declared type must match the real column.
 * Strings exclude `citext` and `text`/`ntext` on mssql (not comparable with `=`).
 */
const ALLOWED: Record<Dialect, Record<DeclaredType, readonly string[]>> = {
  postgres: {
    integer: ['smallint', 'integer', 'bigint'],
    uuid: ['uuid'],
    string: ['text', 'character varying', 'character'],
  },
  mysql: {
    integer: ['tinyint', 'smallint', 'mediumint', 'int', 'integer', 'bigint'],
    // MySQL has no uuid type; a uuid tenant column is char(36).
    uuid: ['char'],
    string: ['char', 'varchar', 'text', 'tinytext', 'mediumtext', 'longtext'],
  },
  mssql: {
    integer: ['tinyint', 'smallint', 'int', 'bigint'],
    uuid: ['uniqueidentifier'],
    // char/nchar are blank-padded, so the exact-bytes term could never match: block them.
    string: ['varchar', 'nvarchar'],
  },
};

/** True when the real column type is compatible with the declared tenant column type. */
export function tenantColumnTypeMatches(
  dialect: Dialect,
  declared: DeclaredType,
  actualDataType: string,
): boolean {
  return ALLOWED[dialect][declared].includes(actualDataType.trim().toLowerCase());
}
