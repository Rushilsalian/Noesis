import { progressKey, type Mode } from './progress';

export const INSTALL_SLUG = 'install';

type Cleared = Readonly<Record<string, unknown>>;

/** Levels open in order. A level cleared before ordering existed stays open, and so does the next one. */
export function isUnlocked(progress: Cleared, mode: Mode, slugs: readonly string[], slug: string): boolean {
  const i = slugs.indexOf(slug);
  if (i <= 0) return i === 0;
  return Boolean(progress[progressKey(mode, slug)] ?? progress[progressKey(mode, slugs[i - 1] as string)]);
}

/** Where a locked visitor should go: the first uncleared level that is open. */
export function nextOpenLevel(progress: Cleared, mode: Mode, slugs: readonly string[]): string {
  return slugs.find((s) => !progress[progressKey(mode, s)] && isUnlocked(progress, mode, slugs, s)) ?? (slugs[0] as string);
}
