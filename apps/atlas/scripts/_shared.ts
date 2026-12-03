import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** Repo root: nearest ancestor of cwd containing pnpm-workspace.yaml. */
export function repoRoot(): string {
  let dir = resolve(process.cwd());
  for (;;) {
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error('Run from inside the repository.');
    dir = parent;
  }
}

/**
 * Load apps/atlas/.env.local into process.env without printing anything. Existing process
 * variables win. Returns whether the file was found.
 */
export function loadAtlasEnv(): boolean {
  const file = join(repoRoot(), 'apps', 'atlas', '.env.local');
  if (!existsSync(file)) return false;
  process.loadEnvFile(file);
  return true;
}

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  return v !== undefined && !v.startsWith('--') ? v : undefined;
}

export function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

/** Print a fixed-text failure (never values) and set a non-zero exit code. */
export function fail(message: string, code = 1): never {
  console.error(message);
  process.exit(code);
}
