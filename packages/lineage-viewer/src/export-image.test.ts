import { colors } from '@noesis/ui/tokens';
import { describe, expect, it } from 'vitest';
import { exportBackground } from './export-image';

describe('exportBackground', () => {
  it('prefers the live theme variable', () => {
    expect(exportBackground(() => ({ live: ' #123456 ', dark: true }))).toBe('#123456');
  });
  it('falls back to the token for the OS scheme', () => {
    expect(exportBackground(() => ({ live: '', dark: false }))).toBe(colors.light.background);
    expect(exportBackground(() => ({ live: '', dark: true }))).toBe(colors.dark.background);
  });
});
