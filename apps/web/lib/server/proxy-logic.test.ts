import { describe, expect, it } from 'vitest';
import { isProtectedPath } from './proxy-logic';

describe('isProtectedPath', () => {
  it.each([
    ['/app', true],
    ['/app/w/acme', true],
    ['/application', false],
    ['/sign-in', false],
    ['/', false],
    ['/api/v1/workspaces', false],
  ])('%s -> %s', (p, expected) => {
    expect(isProtectedPath(p)).toBe(expected);
  });
});
