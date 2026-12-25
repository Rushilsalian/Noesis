import path from 'node:path';

export const DIALECTS = ['tsql', 'postgres', 'mysql', 'oracle', 'snowflake', 'ansi'] as const;
export type Dialect = (typeof DIALECTS)[number];

export const DEFAULT_COMMAND: readonly string[] = ['uvx', 'noesis-lineage'];

export function isDialect(value: string): value is Dialect {
  return (DIALECTS as readonly string[]).includes(value);
}

export interface CliInvocation {
  file: string;
  args: string[];
}

export type BuildResult = { ok: true; invocation: CliInvocation } | { ok: false; error: string };

/**
 * Builds the `scan-files` call. The command is a program plus arguments and is run without a shell,
 * so a value from settings can never become shell syntax. The folder and output are made absolute.
 */
export function buildScanInvocation(opts: {
  command: readonly unknown[];
  workspaceRoot: string;
  sourceFolder: string;
  dialect: string;
  output: string;
}): BuildResult {
  const command = opts.command;
  if (command.length === 0 || command.some((c) => typeof c !== 'string' || c.trim() === '')) {
    return { ok: false, error: 'noesisLineage.cli.command must be a program followed by its arguments, for example ["uvx", "noesis-lineage"].' };
  }
  if (!isDialect(opts.dialect)) {
    return { ok: false, error: `Unknown dialect "${opts.dialect}". Use one of ${DIALECTS.join(', ')}.` };
  }
  const [file, ...base] = command as string[];
  const folder = path.resolve(opts.workspaceRoot, opts.sourceFolder === '' ? '.' : opts.sourceFolder);
  return {
    ok: true,
    invocation: {
      file: file as string,
      args: [...base, 'scan-files', folder, '--dialect', opts.dialect, '-o', path.resolve(opts.workspaceRoot, opts.output)],
    },
  };
}

/** Command line for the output channel. Display only; nothing parses this. */
export function displayInvocation(inv: CliInvocation): string {
  return [inv.file, ...inv.args].map((a) => (/[\s"]/.test(a) ? JSON.stringify(a) : a)).join(' ');
}
