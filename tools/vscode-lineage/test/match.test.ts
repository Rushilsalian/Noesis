import { describe, expect, it } from 'vitest';
import { blankCommentsAndStrings, findHeaders, matchDocument, nodeAtLine, resolveName, splitQualifiedName } from '../src/match';
import { indexFrom, smallGraphText } from './helpers';

describe('splitQualifiedName', () => {
  it('unquotes brackets, double quotes and backticks', () => {
    expect(splitQualifiedName('[dbo].[Order Items]')).toEqual(['dbo', 'Order Items']);
    expect(splitQualifiedName('public."Orders"')).toEqual(['public', 'Orders']);
    expect(splitQualifiedName('`db`.`t`')).toEqual(['db', 't']);
    expect(splitQualifiedName('[a]]b]')).toEqual(['a]b']);
    expect(splitQualifiedName('dbo . orders')).toEqual(['dbo', 'orders']);
  });
  it('rejects text that is not a name', () => {
    expect(splitQualifiedName('select 1')).toBeNull();
    expect(splitQualifiedName('')).toBeNull();
  });
});

describe('findHeaders', () => {
  it('finds CREATE, CREATE OR ALTER and ALTER headers with their lines', () => {
    const sql = [
      'SET NOCOUNT ON;',
      'GO',
      'CREATE   PROCEDURE [dbo].[usp_Archive] @x int AS',
      'BEGIN SELECT 1 END',
      'GO',
      'create or alter view dbo.v_Totals as select 1 a',
      'CREATE OR REPLACE FUNCTION public.f() RETURNS int AS $$ select 1 $$',
      'ALTER TABLE dbo.Orders ADD c int',
    ].join('\n');
    expect(findHeaders(sql)).toEqual([
      { kind: 'procedure', parts: ['dbo', 'usp_Archive'], line: 2 },
      { kind: 'view', parts: ['dbo', 'v_Totals'], line: 5 },
      { kind: 'function', parts: ['public', 'f'], line: 6 },
      { kind: 'table', parts: ['dbo', 'Orders'], line: 7 },
    ]);
  });

  it('accepts the PROC abbreviation and unqualified names', () => {
    expect(findHeaders('CREATE PROC usp_x AS SELECT 1')).toEqual([{ kind: 'procedure', parts: ['usp_x'], line: 0 }]);
  });

  it('ignores headers inside comments and string literals', () => {
    const sql = [
      '-- CREATE PROCEDURE dbo.commented',
      '/* CREATE VIEW dbo.block',
      '   still a comment */',
      "EXEC('CREATE TABLE dbo.dynamic (a int)');",
      'CREATE VIEW dbo.real AS SELECT 1 a',
    ].join('\n');
    expect(findHeaders(sql)).toEqual([{ kind: 'view', parts: ['dbo', 'real'], line: 4 }]);
  });

  it('keeps line numbers across multi-line comments and CRLF', () => {
    const sql = '/* a\r\nb */\r\nCREATE VIEW v1 AS SELECT 1';
    expect(findHeaders(sql)[0]?.line).toBe(2);
  });

  it('blanking preserves length and newlines', () => {
    const sql = "a -- c\n'x\ny' b";
    const out = blankCommentsAndStrings(sql);
    expect(out.length).toBe(sql.length);
    expect(out.split('\n').length).toBe(sql.split('\n').length);
  });
});

describe('resolveName', () => {
  const index = indexFrom(smallGraphText());
  it('matches a qualified name case-insensitively', () => {
    expect(resolveName(index, ['DBO', 'Orders'])?.id).toBe('[dbo].[orders]');
  });
  it('matches an unqualified name when unique', () => {
    expect(resolveName(index, ['usp_Archive'])?.id).toBe('[dbo].[usp_archive]');
  });
  it('prefers the default schema when the bare name is ambiguous, and returns nothing otherwise', () => {
    expect(resolveName(index, ['v_totals'])?.id).toBe('[dbo].[v_totals]');
    expect(resolveName(index, ['reports', 'v_totals'])?.id).toBe('[reports].[v_totals]');
    expect(resolveName(index, ['nope'])).toBeUndefined();
  });
});

describe('matchDocument', () => {
  const index = indexFrom(smallGraphText());

  it('matches by the CREATE header', () => {
    const entries = matchDocument(index, { text: 'CREATE PROCEDURE dbo.usp_Report AS SELECT 1', pathCandidates: ['elsewhere.sql'] });
    expect(entries.map((e) => [e.node.id, e.via, e.line])).toEqual([['[dbo].[usp_report]', 'header', 0]]);
  });

  it('falls back to the node source file and line', () => {
    const entries = matchDocument(index, { text: 'select 1', pathCandidates: ['procs/usp_archive.sql'] });
    expect(entries.map((e) => [e.node.id, e.via, e.line])).toEqual([['[dbo].[usp_archive]', 'source', 2]]);
  });

  it('matches source paths from a nested scan folder and Windows separators', () => {
    const nested = matchDocument(index, { text: '', pathCandidates: ['db\\procs\\usp_archive.sql'] });
    expect(nested.map((e) => e.node.id)).toEqual(['[dbo].[usp_archive]']);
    const absolute = matchDocument(index, { text: '', pathCandidates: ['C:\\repo\\PROCS\\usp_archive.sql'] });
    expect(absolute.map((e) => e.node.id)).toEqual(['[dbo].[usp_archive]']);
  });

  it('does not match a file that only shares a name suffix', () => {
    expect(matchDocument(index, { text: '', pathCandidates: ['myprocs/usp_archive.sql'] })).toEqual([]);
  });

  it('prefers the header and does not duplicate the node', () => {
    const entries = matchDocument(index, {
      text: '\n\nCREATE PROC dbo.usp_archive AS SELECT 1',
      pathCandidates: ['procs/usp_archive.sql'],
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ via: 'header', line: 2 });
  });

  it('never maps a trigger header to another object of the same name', () => {
    const text = 'CREATE TRIGGER usp_report AFTER INSERT ON orders EXECUTE FUNCTION f()';
    expect(matchDocument(index, { text, pathCandidates: ['x.sql'] })).toEqual([]);
  });

  it('returns nothing for a file the graph does not know', () => {
    expect(matchDocument(index, { text: 'CREATE VIEW dbo.unknown AS SELECT 1', pathCandidates: ['x.sql'] })).toEqual([]);
  });
});

describe('nodeAtLine', () => {
  const index = indexFrom(smallGraphText());
  const text = 'CREATE VIEW dbo.v_totals AS SELECT 1 a\nGO\n\nCREATE PROC dbo.usp_report AS SELECT 1';
  const entries = matchDocument(index, { text, pathCandidates: [] });
  it('picks the object the cursor is inside', () => {
    expect(nodeAtLine(entries, 0)?.node.name).toBe('v_totals');
    expect(nodeAtLine(entries, 2)?.node.name).toBe('v_totals');
    expect(nodeAtLine(entries, 3)?.node.name).toBe('usp_report');
    expect(nodeAtLine(entries, 99)?.node.name).toBe('usp_report');
  });
  it('is undefined with no objects', () => {
    expect(nodeAtLine([], 0)).toBeUndefined();
  });
});

describe('the CLI fixture', () => {
  it('matches an AdventureWorks procedure by header', async () => {
    const { fixtureText } = await import('./helpers');
    const idx = indexFrom(fixtureText());
    const entries = matchDocument(idx, { text: 'CREATE PROCEDURE [dbo].[uspLogError] AS SELECT 1', pathCandidates: [] });
    expect(entries[0]?.node.id).toBe('[dbo].[usplogerror]');
  });
});
