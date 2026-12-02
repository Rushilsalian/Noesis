import { describe, expect, it } from 'vitest';
import { isProtectedPath, needsNoindex } from './proxy-logic';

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

describe('needsNoindex', () => {
  it.each([
    ['/lineage/s/abc', true],
    ['/lineage/s', true],
    ['/lineage', false],
    ['/lineage/sx', false],
    ['/app', false],
  ])('%s -> %s', (p, expected) => {
    expect(needsNoindex(p)).toBe(expected);
  });
});
