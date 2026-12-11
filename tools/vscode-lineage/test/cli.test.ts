import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildScanInvocation, displayInvocation, isDialect } from '../src/cli';

const base = { workspaceRoot: path.resolve('/ws'), sourceFolder: 'db', dialect: 'tsql', output: 'lineage.json' };

describe('buildScanInvocation', () => {
  it('builds an argument list for scan-files with absolute paths', () => {
    const r = buildScanInvocation({ ...base, command: ['uvx', 'noesis-lineage'] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.invocation.file).toBe('uvx');
    expect(r.invocation.args).toEqual([
      'noesis-lineage',
      'scan-files',
      path.resolve('/ws', 'db'),
      '--dialect',
      'tsql',
      '-o',
      path.resolve('/ws', 'lineage.json'),
    ]);
  });

  it('never goes through a shell: metacharacters stay inside one argument', () => {
    const r = buildScanInvocation({ ...base, command: ['noesis-lineage'], sourceFolder: 'a; rm -rf /' });
    expect(r.ok && r.invocation.args[1]).toBe(path.resolve('/ws', 'a; rm -rf /'));
  });

  it('makes a folder that looks like a flag absolute', () => {
    const r = buildScanInvocation({ ...base, command: ['x'], sourceFolder: '--output' });
    expect(r.ok && r.invocation.args[1]?.startsWith('-')).toBe(false);
  });

  it('rejects bad commands and dialects', () => {
    expect(buildScanInvocation({ ...base, command: [] }).ok).toBe(false);
    expect(buildScanInvocation({ ...base, command: ['uvx', 3] }).ok).toBe(false);
    expect(buildScanInvocation({ ...base, command: ['uvx', ' '] }).ok).toBe(false);
    expect(buildScanInvocation({ ...base, command: ['uvx'], dialect: 'db2' }).ok).toBe(false);
  });

  it('knows the dialects and prints a readable command', () => {
    expect(isDialect('postgres')).toBe(true);
    expect(isDialect('db2')).toBe(false);
    expect(displayInvocation({ file: 'uvx', args: ['a b', 'c'] })).toBe('uvx "a b" c');
  });
});
