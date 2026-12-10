import { describe, expect, it } from 'vitest';
import { rolledBackBatch } from './mssql';

describe('mssql rolledBackBatch', () => {
  const q = 'select top (@1) name from sys.objects where type = @2';
  const batch = rolledBackBatch(q);

  it('opens the transaction with XACT_ABORT so errors and cancels roll back server-side', () => {
    expect(batch.startsWith('SET NOCOUNT ON; SET XACT_ABORT ON; BEGIN TRANSACTION;\n')).toBe(true);
  });

  it('keeps the statement and its bound parameters unchanged, on its own line', () => {
    expect(batch).toContain(`\n${q}\n`);
  });

  it('always ends with a guarded ROLLBACK and never commits', () => {
    expect(batch.endsWith(';IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;')).toBe(true);
    expect(batch).not.toMatch(/\bCOMMIT\b/i);
  });

  it('separates a statement without a trailing semicolon (CTEs keep working)', () => {
    const cte = 'with t as (select 1 as x) select x from t';
    expect(rolledBackBatch(cte)).toContain(`BEGIN TRANSACTION;\n${cte}\n;IF`);
  });
});
