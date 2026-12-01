import { describe, expect, it } from 'vitest';
import {
  buildRedirectUrl,
  isPlausibleEmail,
  normaliseCode,
  resolveNext,
  safeClientTarget,
} from './sign-in-logic';

describe('sign-in logic', () => {
  it('defaults next to /app and passes it through', () => {
    expect(resolveNext(null)).toBe('/app');
    expect(resolveNext('')).toBe('/app');
    expect(resolveNext('/app/acme')).toBe('/app/acme');
  });
  it('builds an encoded redirect url', () => {
    expect(buildRedirectUrl('https://x.test', '/app/a?b=1')).toBe(
      'https://x.test/auth/callback?next=%2Fapp%2Fa%3Fb%3D1',
    );
  });
  it('validates emails loosely', () => {
    expect(isPlausibleEmail(' a@b.co ')).toBe(true);
    expect(isPlausibleEmail('nope')).toBe(false);
  });
  it('normalises codes to 6 digits', () => {
    expect(normaliseCode('12 34-56789')).toBe('123456');
  });
  it('only navigates to same-origin paths after code verification', () => {
    expect(safeClientTarget('/app/x')).toBe('/app/x');
    expect(safeClientTarget('//evil.test')).toBe('/app');
    expect(safeClientTarget('https://evil.test')).toBe('/app');
    expect(safeClientTarget('/\\evil.test')).toBe('/app');
  });
});
