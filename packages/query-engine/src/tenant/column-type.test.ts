import { describe, expect, it } from 'vitest';
import { tenantColumnTypeMatches } from './column-type';

describe('tenantColumnTypeMatches', () => {
  it.each([
    ['postgres', 'integer', 'bigint', true],
    ['postgres', 'integer', 'text', false],
    ['postgres', 'integer', 'numeric', false],
    ['postgres', 'uuid', 'uuid', true],
    ['postgres', 'uuid', 'text', false],
    ['postgres', 'string', 'character varying', true],
    ['postgres', 'string', 'integer', false],
    ['postgres', 'string', 'citext', false],
    ['mysql', 'integer', 'int', true],
    ['mysql', 'integer', 'varchar', false],
    ['mysql', 'string', 'varchar', true],
    ['mysql', 'string', 'int', false],
    ['mysql', 'string', 'decimal', false],
    ['mysql', 'uuid', 'char', true],
    ['mssql', 'integer', 'int', true],
    ['mssql', 'integer', 'nvarchar', false],
    ['mssql', 'uuid', 'uniqueidentifier', true],
    ['mssql', 'string', 'nvarchar', true],
    ['mssql', 'string', 'ntext', false],
    ['mssql', 'string', 'char', false],
    ['mssql', 'string', 'nchar', false],
    ['mssql', 'string', 'varchar', true],
    ['mssql', 'string', 'int', false],
  ] as const)('%s %s on %s -> %s', (dialect, declared, actual, expected) => {
    expect(tenantColumnTypeMatches(dialect, declared, actual)).toBe(expected);
  });
  it('is case and whitespace insensitive', () => {
    expect(tenantColumnTypeMatches('mssql', 'string', ' NVarChar ')).toBe(true);
  });
});
