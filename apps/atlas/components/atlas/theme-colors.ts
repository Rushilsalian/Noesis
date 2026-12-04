import { colors, sequential, type ColorToken } from '@noesis/ui/tokens';

/**
 * Canvas and MapLibre cannot read CSS variables, so they take resolved colours. The live value is read
 * from the document (it follows light, dark and the theme toggle); the light token is the fallback for
 * the server and tests.
 */
export function tokenColor(name: string): string {
  if (typeof document !== 'undefined') {
    const live = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
    if (live !== '') return live;
  }
  const seq = /^seq-([1-7])$/.exec(name);
  if (seq) return sequential.light[Number(seq[1]) - 1] as string;
  return colors.light[name as ColorToken];
}
