import { describe, expect, it } from 'vitest';
import { THEME_SCRIPT, isThemePreference } from './theme';

function run(stored: string | null, initial: string[] = []): string[] {
  const classes = new Set(initial);
  const document = {
    documentElement: {
      classList: {
        add: (c: string) => classes.add(c),
        remove: (...cs: string[]) => cs.forEach((c) => classes.delete(c)),
      },
    },
  };
  const localStorage = { getItem: () => stored };
  new Function('document', 'localStorage', THEME_SCRIPT)(document, localStorage);
  return [...classes];
}

describe('THEME_SCRIPT', () => {
  it('applies a stored light/dark class and clears the other', () => {
    expect(run('dark', ['light'])).toEqual(['dark']);
    expect(run('light', ['dark'])).toEqual(['light']);
  });

  it('leaves the OS preference in charge for System or junk values', () => {
    expect(run(null, ['dark'])).toEqual([]);
    expect(run('purple')).toEqual([]);
  });

  it('never throws when storage is unavailable', () => {
    const throwing = { getItem: () => { throw new Error('denied'); } };
    expect(() => new Function('document', 'localStorage', THEME_SCRIPT)({}, throwing)).not.toThrow();
  });
});

describe('isThemePreference', () => {
  it('accepts only the three preferences', () => {
    expect(['system', 'light', 'dark'].every(isThemePreference)).toBe(true);
    expect(isThemePreference('auto')).toBe(false);
  });
});
